import "server-only";

import {
  getAnalysisReportDetailForSession,
  getSnapshotDetailById,
  updateAnalysisReport,
} from "@/server/db/queries";
import type { SnapshotDetailRow } from "@/server/db/queries";
import {
  analyzeSnapshot,
  ANALYZER_VERSION,
  deterministicAnalysisResultSchema,
  type SnapshotAnalysisInput,
} from "@/server/analysis";
import { logServerError, toAppError } from "@/server/http/errors";
import { DETERMINISTIC_ANALYSIS_SCHEMA_VERSION } from "@/types/report-analysis";
import type { DeterministicAnalysisResult, ReportAnalysisState } from "@/types/report-analysis";

function createFailedAnalysisResult(): DeterministicAnalysisResult {
  return {
    status: "failed",
    schemaVersion: DETERMINISTIC_ANALYSIS_SCHEMA_VERSION,
    analyzerVersion: ANALYZER_VERSION,
    error: {
      code: "ANALYSIS_FAILED",
      message:
        "Deterministic analysis could not be completed for this snapshot. You can try running it again.",
    },
  };
}

function toSnapshotAnalysisInput(row: SnapshotDetailRow): SnapshotAnalysisInput {
  return {
    commitSha: row.commitSha,
    tree: row.tree,
    sourceFiles: row.sourceFiles,
    fileCount: row.fileCount,
    sourceFileCount: row.sourceFileCount,
    retainedBytes: row.retainedBytes,
    treeTruncated: row.treeTruncated,
  };
}

export function parseStoredAnalysisResult(value: unknown): DeterministicAnalysisResult | null {
  if (value === null || value === undefined) return null;
  const parsed = deterministicAnalysisResultSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function toReportAnalysisState(value: unknown): ReportAnalysisState {
  if (value === null || value === undefined) return { status: "not_run" };

  const parsed = deterministicAnalysisResultSchema.safeParse(value);
  if (!parsed.success) {
    return {
      status: "failed",
      message: "The stored analysis result could not be read. Run analysis again.",
    };
  }

  if (parsed.data.status === "failed") {
    return { status: "failed", message: parsed.data.error.message };
  }

  return { status: "completed", result: parsed.data };
}

/**
 * Loads the persisted snapshot by id and runs the pure deterministic engine.
 * The caller is responsible for persisting the returned result.
 */
export async function runAnalysisForStoredSnapshot(
  snapshotId: string,
): Promise<DeterministicAnalysisResult> {
  try {
    const snapshot = await getSnapshotDetailById(snapshotId);
    if (!snapshot) throw new Error("Snapshot not found.");

    const result = analyzeSnapshot(toSnapshotAnalysisInput(snapshot));
    return deterministicAnalysisResultSchema.parse(result);
  } catch (error) {
    const appError = toAppError(error);
    logServerError("analysis", error, appError);
    return createFailedAnalysisResult();
  }
}

/**
 * Session-scoped manual analysis for completed reports that already have a
 * stored snapshot but no current result (for example, Stage 2 reports).
 */
export async function runDeterministicAnalysisForReport(
  reportId: string,
  sessionId: string,
): Promise<ReportAnalysisState | null> {
  const report = await getAnalysisReportDetailForSession(reportId, sessionId);
  if (!report || report.status !== "completed" || !report.snapshotId) return null;

  const existing = parseStoredAnalysisResult(report.result);
  if (existing?.status === "completed" && existing.analyzerVersion === ANALYZER_VERSION) {
    return { status: "completed", result: existing };
  }

  const result = await runAnalysisForStoredSnapshot(report.snapshotId);
  await updateAnalysisReport(report.id, {
    result,
    analyzerVersion: result.analyzerVersion,
  });

  return result.status === "completed"
    ? { status: "completed", result }
    : { status: "failed", message: result.error.message };
}
