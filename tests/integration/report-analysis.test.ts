import { beforeEach, describe, expect, it, vi } from "vitest";

import { analyzeSnapshot, ANALYZER_VERSION } from "@/server/analysis";
import type { SnapshotDetailRow } from "@/server/db/queries";
import { makeNextAppSnapshot } from "../fixtures/snapshots/next-app";

const queryMocks = vi.hoisted(() => ({
  getAnalysisReportDetailForSession: vi.fn(),
  getSnapshotDetailById: vi.fn(),
  updateAnalysisReport: vi.fn(),
}));

const errorMocks = vi.hoisted(() => ({
  logServerError: vi.fn(),
  toAppError: vi.fn((error: unknown) => ({
    status: 500,
    code: "INTERNAL_ERROR",
    message: error instanceof Error ? error.message : "Internal error",
    retryable: true,
  })),
}));

vi.mock("@/server/db/queries", () => queryMocks);
vi.mock("@/server/http/errors", () => errorMocks);

import {
  parseStoredAnalysisResult,
  runAnalysisForStoredSnapshot,
  runDeterministicAnalysisForReport,
  toReportAnalysisState,
} from "@/server/services/report-analysis";

function makeSnapshotRow(): SnapshotDetailRow {
  const input = makeNextAppSnapshot();
  return {
    id: "snapshot-1",
    commitSha: input.commitSha,
    fileCount: input.fileCount,
    sourceFileCount: input.sourceFileCount,
    retainedBytes: input.retainedBytes,
    archiveBytes: 2048,
    treeTruncated: input.treeTruncated,
    tree: input.tree,
    sourceFiles: input.sourceFiles,
    fetchedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function makeReportRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "report-1",
    repositoryId: "repository-1",
    snapshotId: "snapshot-1",
    repositoryOwner: "octocat",
    repositoryName: "fixture-app",
    status: "completed",
    stage: "completed",
    errorCode: null,
    errorMessage: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    startedAt: new Date("2026-01-01T00:00:00.000Z"),
    completedAt: new Date("2026-01-01T00:00:00.000Z"),
    result: null,
    analyzerVersion: null,
    aiModel: null,
    promptVersion: null,
    ...overrides,
  };
}

describe("report analysis service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the persisted snapshot and runs the deterministic engine without mutating the report", async () => {
    const row = makeSnapshotRow();
    queryMocks.getSnapshotDetailById.mockResolvedValue(row);

    const result = await runAnalysisForStoredSnapshot("snapshot-1");

    expect(queryMocks.getSnapshotDetailById).toHaveBeenCalledWith("snapshot-1");
    expect(result.status).toBe("completed");
    if (result.status === "completed") {
      expect(result.analyzerVersion).toBe(ANALYZER_VERSION);
      expect(result.findings.length).toBeGreaterThan(0);
    }
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("returns a safe failed result when the snapshot cannot be loaded", async () => {
    queryMocks.getSnapshotDetailById.mockResolvedValue(undefined);

    const result = await runAnalysisForStoredSnapshot("missing-snapshot");

    expect(result.status).toBe("failed");
    if (result.status === "failed") {
      expect(result.error.code).toBe("ANALYSIS_FAILED");
      expect(result.error.message).toMatch(/could not be completed/i);
    }
    expect(errorMocks.logServerError).toHaveBeenCalled();
  });

  it("persists result and analyzerVersion for a completed session report", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    queryMocks.getSnapshotDetailById.mockResolvedValue(makeSnapshotRow());
    queryMocks.updateAnalysisReport.mockResolvedValue(makeReportRow());

    const state = await runDeterministicAnalysisForReport("report-1", "session-1");

    expect(state?.status).toBe("completed");
    expect(queryMocks.getAnalysisReportDetailForSession).toHaveBeenCalledWith(
      "report-1",
      "session-1",
    );
    expect(queryMocks.updateAnalysisReport).toHaveBeenCalledTimes(1);
    const [reportId, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(reportId).toBe("report-1");
    expect(patch.analyzerVersion).toBe(ANALYZER_VERSION);
    expect((patch.result as { status: string }).status).toBe("completed");
    expect(patch).not.toHaveProperty("aiModel");
    expect(patch).not.toHaveProperty("promptVersion");
    expect(patch).not.toHaveProperty("aiInsights");
  });

  it("does not mutate missing, unauthorized, or active reports", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(undefined);
    await expect(runDeterministicAnalysisForReport("report-1", "session-1")).resolves.toBeNull();

    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(
      makeReportRow({ status: "processing" }),
    );
    await expect(runDeterministicAnalysisForReport("report-1", "session-1")).resolves.toBeNull();

    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(
      makeReportRow({ snapshotId: null }),
    );
    await expect(runDeterministicAnalysisForReport("report-1", "session-1")).resolves.toBeNull();

    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
    expect(queryMocks.getSnapshotDetailById).not.toHaveBeenCalled();
  });

  it("is idempotent for an existing current-version completed result", async () => {
    const existing = analyzeSnapshot(makeNextAppSnapshot());
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(
      makeReportRow({ result: existing, analyzerVersion: ANALYZER_VERSION }),
    );

    const state = await runDeterministicAnalysisForReport("report-1", "session-1");

    expect(state?.status).toBe("completed");
    expect(queryMocks.getSnapshotDetailById).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("maps stored results to explicit UI states", () => {
    expect(toReportAnalysisState(null)).toEqual({ status: "not_run" });

    const completed = analyzeSnapshot(makeNextAppSnapshot());
    expect(toReportAnalysisState(completed)).toMatchObject({ status: "completed" });

    expect(
      toReportAnalysisState({
        status: "failed",
        schemaVersion: 1,
        analyzerVersion: ANALYZER_VERSION,
        error: { code: "ANALYSIS_FAILED", message: "Safe failure." },
      }),
    ).toEqual({ status: "failed", message: "Safe failure." });

    expect(toReportAnalysisState({ broken: true })).toMatchObject({
      status: "failed",
      message: expect.stringMatching(/could not be read/i),
    });
    expect(parseStoredAnalysisResult({ broken: true })).toBeNull();
  });
});
