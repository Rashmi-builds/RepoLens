import type { AiInsightsState } from "@/types/ai-insights";
import type { ReportAnalysisState } from "@/types/report-analysis";

export const ANALYSIS_STATUSES = ["queued", "processing", "completed", "failed"] as const;

export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

export const ANALYSIS_STAGES = [
  "queued",
  "fetching_repository",
  "downloading_archive",
  "extracting_sources",
  "saving_snapshot",
  "analyzing",
  "completed",
] as const;

export type AnalysisStage = (typeof ANALYSIS_STAGES)[number];

export type SnapshotTreeEntry = {
  path: string;
  size: number;
  kind: "source" | "other";
};

export type SnapshotSourceFile = {
  path: string;
  size: number;
  content: string;
};

export type RepositorySummary = {
  owner: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  description: string | null;
  defaultBranch: string | null;
  primaryLanguage: string | null;
  license: string | null;
  stars: number | null;
  forks: number | null;
  isArchived: boolean | null;
};

export type SnapshotSummary = {
  commitSha: string;
  fileCount: number;
  sourceFileCount: number;
  retainedBytes: number;
  archiveBytes: number;
  treeTruncated: boolean;
};

export type SnapshotFileEntry = {
  path: string;
  size: number;
};

export type SnapshotDetail = SnapshotSummary & {
  tree: SnapshotTreeEntry[];
  sourceFiles: SnapshotFileEntry[];
  fetchedAt: string;
};

export type AnalysisReportError = {
  code: string;
  message: string;
  retryable: boolean;
};

export type AnalysisReportDto = {
  id: string;
  status: AnalysisStatus;
  stage: AnalysisStage;
  error: AnalysisReportError | null;
  repository: RepositorySummary;
  snapshot: SnapshotSummary | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type ReportPageData = {
  report: AnalysisReportDto;
  snapshot: SnapshotDetail | null;
  analysis: ReportAnalysisState;
  aiInsights: AiInsightsState;
};

export type CreateAnalysisRequest = {
  url: string;
};

export type CreateAnalysisResponse = {
  report: AnalysisReportDto;
};

export type GetAnalysisResponse = {
  report: AnalysisReportDto;
};

export type ApiErrorResponse = {
  error: {
    code: string;
    message: string;
    field?: string;
    retryable: boolean;
  };
};
