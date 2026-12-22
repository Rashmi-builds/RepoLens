import "server-only";

import { AppError, logServerError, toAppError } from "@/server/http/errors";
import {
  claimQueuedReportForProcessing,
  createQueuedAnalysisReport,
  createSnapshotIfAbsent,
  getAnalysisReportForSession,
  getRepositorySummary,
  getSnapshotSummaryByCommit,
  getSnapshotSummaryById,
  markStaleReportFailed,
  pruneRepositorySnapshots,
  updateAnalysisReport,
  upsertRepository,
} from "@/server/db/queries";
import type { AnalysisReportStatusRow } from "@/server/db/queries";
import { downloadRepositoryArchive, extractRepositoryArchive } from "@/server/github/archive";
import { fetchDefaultBranchCommit, fetchRepositoryMetadata } from "@/server/github/repository";
import { runAnalysisForStoredSnapshot } from "@/server/services/report-analysis";
import type { ParsedRepositoryUrl } from "@/lib/repository-url";
import type {
  AnalysisReportDto,
  AnalysisStage,
  AnalysisStatus,
  RepositorySummary,
  SnapshotSummary,
} from "@/types/analysis";

export const STALE_AFTER_MS = 3 * 60 * 1000;
const KEPT_SNAPSHOTS_PER_REPOSITORY = 3;
const MAX_ERROR_MESSAGE_LENGTH = 500;

const RETRYABLE_ERROR_CODES = new Set([
  "GITHUB_RATE_LIMITED",
  "GITHUB_UNAVAILABLE",
  "GITHUB_TIMEOUT",
  "DATABASE_UNAVAILABLE",
  "INGESTION_STALE",
  "INTERNAL_ERROR",
]);

function fallbackRepositorySummary(report: AnalysisReportStatusRow): RepositorySummary {
  return {
    owner: report.repositoryOwner,
    name: report.repositoryName,
    fullName: `${report.repositoryOwner}/${report.repositoryName}`,
    htmlUrl: `https://github.com/${report.repositoryOwner}/${report.repositoryName}`,
    description: null,
    defaultBranch: null,
    primaryLanguage: null,
    license: null,
    stars: null,
    forks: null,
    isArchived: null,
  };
}

type ReportDtoOverrides = {
  repository?: RepositorySummary;
  snapshot?: SnapshotSummary | null;
};

export async function buildReportDto(
  report: AnalysisReportStatusRow,
  overrides: ReportDtoOverrides = {},
): Promise<AnalysisReportDto> {
  let repository = overrides.repository ?? fallbackRepositorySummary(report);

  if (!overrides.repository && report.repositoryId) {
    const storedRepository = await getRepositorySummary(report.repositoryId);
    if (storedRepository) repository = storedRepository;
  }

  let snapshot: SnapshotSummary | null = null;
  if (overrides.snapshot !== undefined) {
    snapshot = overrides.snapshot;
  } else if (report.snapshotId) {
    const storedSnapshot = await getSnapshotSummaryById(report.snapshotId);
    if (storedSnapshot) {
      snapshot = {
        commitSha: storedSnapshot.commitSha,
        fileCount: storedSnapshot.fileCount,
        sourceFileCount: storedSnapshot.sourceFileCount,
        retainedBytes: storedSnapshot.retainedBytes,
        archiveBytes: storedSnapshot.archiveBytes,
        treeTruncated: storedSnapshot.treeTruncated,
      };
    }
  }

  const error = report.errorCode
    ? {
        code: report.errorCode,
        message: report.errorMessage ?? "The analysis failed. Please try again.",
        retryable: RETRYABLE_ERROR_CODES.has(report.errorCode),
      }
    : null;

  return {
    id: report.id,
    status: report.status as AnalysisStatus,
    stage: report.stage as AnalysisStage,
    error,
    repository,
    snapshot,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    startedAt: report.startedAt?.toISOString() ?? null,
    completedAt: report.completedAt?.toISOString() ?? null,
  };
}

export async function createQueuedAnalysis(
  parsedUrl: ParsedRepositoryUrl,
  sessionId: string,
): Promise<AnalysisReportDto> {
  const report = await createQueuedAnalysisReport({
    owner: parsedUrl.owner,
    name: parsedUrl.name,
    sessionId,
  });

  return buildReportDto(report);
}

export async function getAnalysisStatus(
  reportId: string,
  sessionId: string,
): Promise<AnalysisReportDto | null> {
  let report = await getAnalysisReportForSession(reportId, sessionId);
  if (!report) return null;

  const isActive = report.status === "queued" || report.status === "processing";
  const updatedAt = report.updatedAt.getTime();

  if (isActive && Date.now() - updatedAt > STALE_AFTER_MS) {
    const cutoff = new Date(Date.now() - STALE_AFTER_MS);
    const failedReport = await markStaleReportFailed(report.id, cutoff);

    if (failedReport) {
      report = failedReport;
    } else {
      const refreshed = await getAnalysisReportForSession(reportId, sessionId);
      if (refreshed) report = refreshed;
    }
  }

  return buildReportDto(report);
}

async function completeReportWithAnalysis(reportId: string, snapshotId: string): Promise<void> {
  await updateAnalysisReport(reportId, { stage: "analyzing" });
  const result = await runAnalysisForStoredSnapshot(snapshotId);

  await updateAnalysisReport(reportId, {
    status: "completed",
    stage: "completed",
    snapshotId,
    result,
    analyzerVersion: result.analyzerVersion,
    completedAt: new Date(),
    errorCode: null,
    errorMessage: null,
  });
}

export async function processAnalysisReport(reportId: string): Promise<void> {
  try {
    const claimed = await claimQueuedReportForProcessing(reportId);
    if (!claimed) return;

    const metadata = await fetchRepositoryMetadata(claimed.repositoryOwner, claimed.repositoryName);

    const repository = await upsertRepository({
      githubId: metadata.githubId,
      owner: metadata.owner,
      name: metadata.name,
      fullName: metadata.fullName,
      htmlUrl: metadata.htmlUrl,
      description: metadata.description,
      defaultBranch: metadata.defaultBranch,
      primaryLanguage: metadata.primaryLanguage,
      license: metadata.license,
      topics: metadata.topics,
      stars: metadata.stars,
      forks: metadata.forks,
      isArchived: metadata.isArchived,
      isFork: metadata.isFork,
      pushedAt: metadata.pushedAt,
      githubCreatedAt: metadata.githubCreatedAt,
    });

    await updateAnalysisReport(reportId, {
      repositoryId: repository.id,
      repositoryOwner: repository.owner,
      repositoryName: repository.name,
      stage: "fetching_repository",
    });

    const commitSha = await fetchDefaultBranchCommit(
      metadata.owner,
      metadata.name,
      metadata.defaultBranch,
      metadata.sizeKb,
    );

    const existingSnapshot = await getSnapshotSummaryByCommit(repository.id, commitSha);
    if (existingSnapshot) {
      await completeReportWithAnalysis(reportId, existingSnapshot.id);
      return;
    }

    await updateAnalysisReport(reportId, { stage: "downloading_archive" });
    const archive = await downloadRepositoryArchive(metadata.owner, metadata.name, commitSha);

    await updateAnalysisReport(reportId, { stage: "extracting_sources" });
    const extracted = await extractRepositoryArchive(archive.buffer);

    await updateAnalysisReport(reportId, { stage: "saving_snapshot" });
    const snapshot = await createSnapshotIfAbsent({
      repositoryId: repository.id,
      commitSha,
      tree: extracted.tree,
      sourceFiles: extracted.sourceFiles,
      fileCount: extracted.fileCount,
      sourceFileCount: extracted.sourceFileCount,
      retainedBytes: extracted.retainedBytes,
      archiveBytes: archive.archiveBytes,
      treeTruncated: extracted.treeTruncated,
    });

    await completeReportWithAnalysis(reportId, snapshot.id);

    try {
      await pruneRepositorySnapshots(repository.id, KEPT_SNAPSHOTS_PER_REPOSITORY, snapshot.id);
    } catch (pruneError) {
      const pruneAppError = toAppError(pruneError);
      logServerError("ingestion.prune", pruneError, pruneAppError);
    }
  } catch (error) {
    const appError = toAppError(error);

    if (!(error instanceof AppError) || appError.status >= 500) {
      logServerError("ingestion", error, appError);
    }

    try {
      await updateAnalysisReport(reportId, {
        status: "failed",
        errorCode: appError.code,
        errorMessage: appError.message.slice(0, MAX_ERROR_MESSAGE_LENGTH),
        completedAt: new Date(),
      });
    } catch (updateError) {
      const updateAppError = toAppError(updateError);
      logServerError("ingestion.failureUpdate", updateError, updateAppError);
    }
  }
}
