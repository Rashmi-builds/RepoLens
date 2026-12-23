import { beforeEach, describe, expect, it, vi } from "vitest";

import { ANALYZER_VERSION } from "@/server/analysis";
import type { SnapshotDetailRow } from "@/server/db/queries";
import type { RepositoryMetadata } from "@/server/github/types";
import { makeNextAppSnapshot } from "../fixtures/snapshots/next-app";

const queryMocks = vi.hoisted(() => ({
  claimQueuedReportForProcessing: vi.fn(),
  createQueuedAnalysisReport: vi.fn(),
  createSnapshotIfAbsent: vi.fn(),
  getAnalysisReportForSession: vi.fn(),
  getRepositorySummary: vi.fn(),
  getSnapshotDetailById: vi.fn(),
  getSnapshotSummaryByCommit: vi.fn(),
  getSnapshotSummaryById: vi.fn(),
  markStaleReportFailed: vi.fn(),
  pruneRepositorySnapshots: vi.fn(),
  updateAnalysisReport: vi.fn(),
  upsertRepository: vi.fn(),
}));

const repositoryMocks = vi.hoisted(() => ({
  fetchDefaultBranchCommit: vi.fn(),
  fetchRepositoryMetadata: vi.fn(),
}));

const archiveMocks = vi.hoisted(() => ({
  downloadRepositoryArchive: vi.fn(),
  extractRepositoryArchive: vi.fn(),
}));

const errorMocks = vi.hoisted(() => ({
  AppError: class AppError extends Error {
    status: number;
    code: string;
    retryable: boolean;
    constructor(options: { status?: number; code: string; message: string; retryable?: boolean }) {
      super(options.message);
      this.status = options.status ?? 500;
      this.code = options.code;
      this.retryable = options.retryable ?? false;
    }
  },
  logServerError: vi.fn(),
  toAppError: vi.fn((error: unknown) => ({
    status: 500,
    code: "INTERNAL_ERROR",
    message: error instanceof Error ? error.message : "Internal error",
    retryable: true,
  })),
}));

vi.mock("@/server/db/queries", () => queryMocks);
vi.mock("@/server/github/repository", () => repositoryMocks);
vi.mock("@/server/github/archive", () => archiveMocks);
vi.mock("@/server/http/errors", () => errorMocks);

import { processAnalysisReport } from "@/server/services/ingestion";

const SNAPSHOT_INPUT = makeNextAppSnapshot();

const METADATA: RepositoryMetadata = {
  githubId: 123,
  owner: "octocat",
  name: "fixture-app",
  fullName: "octocat/fixture-app",
  htmlUrl: "https://github.com/octocat/fixture-app",
  description: null,
  defaultBranch: "main",
  primaryLanguage: "TypeScript",
  license: "MIT",
  topics: [],
  stars: 1,
  forks: 0,
  isArchived: false,
  isFork: false,
  pushedAt: new Date("2026-01-01T00:00:00.000Z"),
  githubCreatedAt: new Date("2025-01-01T00:00:00.000Z"),
  sizeKb: 12,
};

function claimedReport() {
  return {
    id: "report-1",
    repositoryOwner: "octocat",
    repositoryName: "fixture-app",
    status: "processing",
  };
}

function snapshotRow(id = "snapshot-1"): SnapshotDetailRow {
  return {
    id,
    commitSha: SNAPSHOT_INPUT.commitSha,
    fileCount: SNAPSHOT_INPUT.fileCount,
    sourceFileCount: SNAPSHOT_INPUT.sourceFileCount,
    retainedBytes: SNAPSHOT_INPUT.retainedBytes,
    archiveBytes: 100,
    treeTruncated: SNAPSHOT_INPUT.treeTruncated,
    tree: SNAPSHOT_INPUT.tree,
    sourceFiles: SNAPSHOT_INPUT.sourceFiles,
    fetchedAt: new Date("2026-01-01T00:00:00.000Z"),
  };
}

function snapshotSummary(id = "snapshot-1") {
  return {
    id,
    commitSha: SNAPSHOT_INPUT.commitSha,
    fileCount: SNAPSHOT_INPUT.fileCount,
    sourceFileCount: SNAPSHOT_INPUT.sourceFileCount,
    retainedBytes: SNAPSHOT_INPUT.retainedBytes,
    archiveBytes: 100,
    treeTruncated: SNAPSHOT_INPUT.treeTruncated,
  };
}

function setupSuccessfulIngestion() {
  queryMocks.claimQueuedReportForProcessing.mockResolvedValue(claimedReport());
  repositoryMocks.fetchRepositoryMetadata.mockResolvedValue(METADATA);
  queryMocks.upsertRepository.mockResolvedValue({
    id: "repository-1",
    owner: METADATA.owner,
    name: METADATA.name,
  });
  repositoryMocks.fetchDefaultBranchCommit.mockResolvedValue(SNAPSHOT_INPUT.commitSha);
  archiveMocks.downloadRepositoryArchive.mockResolvedValue({
    buffer: Buffer.from(""),
    archiveBytes: 100,
  });
  archiveMocks.extractRepositoryArchive.mockResolvedValue({
    tree: SNAPSHOT_INPUT.tree,
    sourceFiles: SNAPSHOT_INPUT.sourceFiles,
    fileCount: SNAPSHOT_INPUT.fileCount,
    sourceFileCount: SNAPSHOT_INPUT.sourceFileCount,
    retainedBytes: SNAPSHOT_INPUT.retainedBytes,
    treeTruncated: SNAPSHOT_INPUT.treeTruncated,
  });
  queryMocks.createSnapshotIfAbsent.mockResolvedValue(snapshotSummary());
  queryMocks.getSnapshotSummaryByCommit.mockResolvedValue(undefined);
  queryMocks.getSnapshotDetailById.mockResolvedValue(snapshotRow());
  queryMocks.updateAnalysisReport.mockResolvedValue(undefined);
  queryMocks.pruneRepositorySnapshots.mockResolvedValue(0);
}

describe("processAnalysisReport deterministic analysis integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("analyzes a newly stored snapshot and persists the result with the completed report", async () => {
    setupSuccessfulIngestion();

    await processAnalysisReport("report-1");

    expect(queryMocks.createSnapshotIfAbsent).toHaveBeenCalledTimes(1);
    expect(queryMocks.getSnapshotDetailById).toHaveBeenCalledWith("snapshot-1");

    const patches = queryMocks.updateAnalysisReport.mock.calls.map(
      (call) => call[1] as Record<string, unknown>,
    );
    expect(patches.some((patch) => patch.stage === "analyzing")).toBe(true);
    expect(patches.some((patch) => patch.status === "failed")).toBe(false);

    const finalPatch = patches[patches.length - 1];
    expect(finalPatch).toMatchObject({
      status: "completed",
      stage: "completed",
      snapshotId: "snapshot-1",
      analyzerVersion: ANALYZER_VERSION,
      errorCode: null,
      errorMessage: null,
    });
    const result = finalPatch?.result as { status: string; findings: unknown[] };
    expect(result.status).toBe("completed");
    expect(result.findings.length).toBeGreaterThan(0);
    expect(finalPatch).not.toHaveProperty("aiModel");
    expect(finalPatch).not.toHaveProperty("promptVersion");
    expect(finalPatch).not.toHaveProperty("aiInsights");
  });

  it("runs analysis on a reused stored snapshot before completing the report", async () => {
    setupSuccessfulIngestion();
    queryMocks.getSnapshotSummaryByCommit.mockResolvedValue(snapshotSummary("snapshot-existing"));
    queryMocks.getSnapshotDetailById.mockResolvedValue(snapshotRow("snapshot-existing"));

    await processAnalysisReport("report-1");

    expect(archiveMocks.downloadRepositoryArchive).not.toHaveBeenCalled();
    expect(queryMocks.createSnapshotIfAbsent).not.toHaveBeenCalled();
    expect(queryMocks.getSnapshotDetailById).toHaveBeenCalledWith("snapshot-existing");

    const patches = queryMocks.updateAnalysisReport.mock.calls.map(
      (call) => call[1] as Record<string, unknown>,
    );
    const finalPatch = patches[patches.length - 1];
    expect(finalPatch).toMatchObject({
      status: "completed",
      snapshotId: "snapshot-existing",
      analyzerVersion: ANALYZER_VERSION,
    });
    expect((finalPatch?.result as { status: string }).status).toBe("completed");
  });

  it("stores a safe failed analysis result while preserving the completed snapshot report", async () => {
    setupSuccessfulIngestion();
    queryMocks.getSnapshotDetailById.mockResolvedValue(undefined);

    await processAnalysisReport("report-1");

    const patches = queryMocks.updateAnalysisReport.mock.calls.map(
      (call) => call[1] as Record<string, unknown>,
    );
    expect(patches.some((patch) => patch.status === "failed")).toBe(false);

    const finalPatch = patches[patches.length - 1];
    expect(finalPatch).toMatchObject({
      status: "completed",
      stage: "completed",
      snapshotId: "snapshot-1",
      analyzerVersion: ANALYZER_VERSION,
    });
    expect(finalPatch?.result).toEqual({
      status: "failed",
      schemaVersion: 1,
      analyzerVersion: ANALYZER_VERSION,
      error: {
        code: "ANALYSIS_FAILED",
        message:
          "Deterministic analysis could not be completed for this snapshot. You can try running it again.",
      },
    });
    expect(errorMocks.logServerError).toHaveBeenCalled();
  });
});
