import "server-only";

import {
  getAnalysisReportDetailForSession,
  getRepositorySummary,
  getSnapshotDetailById,
  markStaleReportFailed,
} from "@/server/db/queries";
import type { SnapshotDetailRow } from "@/server/db/queries";
import { getReportAiInsightsState } from "@/server/services/ai-insights";
import { buildReportDto, STALE_AFTER_MS } from "@/server/services/ingestion";
import { toReportAnalysisState } from "@/server/services/report-analysis";
import type {
  AnalysisStatus,
  ReportPageData,
  SnapshotDetail,
  SnapshotSummary,
} from "@/types/analysis";

function isActiveStatus(status: AnalysisStatus): boolean {
  return status === "queued" || status === "processing";
}

function toSnapshotDetail(row: SnapshotDetailRow): SnapshotDetail {
  return {
    commitSha: row.commitSha,
    fileCount: row.fileCount,
    sourceFileCount: row.sourceFileCount,
    retainedBytes: row.retainedBytes,
    archiveBytes: row.archiveBytes,
    treeTruncated: row.treeTruncated,
    tree: row.tree,
    sourceFiles: row.sourceFiles.map(({ path, size }) => ({ path, size })),
    fetchedAt: row.fetchedAt.toISOString(),
  };
}

function toSnapshotSummary(snapshot: SnapshotDetail): SnapshotSummary {
  return {
    commitSha: snapshot.commitSha,
    fileCount: snapshot.fileCount,
    sourceFileCount: snapshot.sourceFileCount,
    retainedBytes: snapshot.retainedBytes,
    archiveBytes: snapshot.archiveBytes,
    treeTruncated: snapshot.treeTruncated,
  };
}

export async function getReportPageData(
  reportId: string,
  sessionId: string,
): Promise<ReportPageData | null> {
  let reportRow = await getAnalysisReportDetailForSession(reportId, sessionId);
  if (!reportRow) return null;

  if (
    isActiveStatus(reportRow.status) &&
    Date.now() - reportRow.updatedAt.getTime() > STALE_AFTER_MS
  ) {
    await markStaleReportFailed(reportRow.id, new Date(Date.now() - STALE_AFTER_MS));
    reportRow = (await getAnalysisReportDetailForSession(reportId, sessionId)) ?? reportRow;
  }

  const repository = reportRow.repositoryId
    ? await getRepositorySummary(reportRow.repositoryId)
    : undefined;
  const snapshotRow = reportRow.snapshotId
    ? await getSnapshotDetailById(reportRow.snapshotId)
    : undefined;
  const snapshot = snapshotRow ? toSnapshotDetail(snapshotRow) : null;

  const report = await buildReportDto(reportRow, {
    repository,
    snapshot: snapshot ? toSnapshotSummary(snapshot) : null,
  });
  const analysis = toReportAnalysisState(reportRow.result);
  const aiInsights = await getReportAiInsightsState(reportRow, analysis);

  return {
    report,
    snapshot,
    analysis,
    aiInsights,
  };
}
