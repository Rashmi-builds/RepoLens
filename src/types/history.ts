import type { AnalysisReportError, AnalysisStage, AnalysisStatus } from "@/types/analysis";

export const ANALYSIS_HISTORY_STATUS_FILTERS = [
  "all",
  "queued",
  "processing",
  "completed",
  "failed",
] as const;

export type AnalysisHistoryStatusFilter = (typeof ANALYSIS_HISTORY_STATUS_FILTERS)[number];

export const ANALYSIS_HISTORY_SORTS = ["newest", "oldest", "updated", "name"] as const;

export type AnalysisHistorySort = (typeof ANALYSIS_HISTORY_SORTS)[number];

export type AnalysisHistoryQuery = {
  query: string;
  status: AnalysisHistoryStatusFilter;
  sort: AnalysisHistorySort;
  page: number;
  pageSize: number;
};

/**
 * Lightweight database projection for history/dashboard rows. Only the few
 * analysis fields needed for list summaries are extracted; the full stored
 * result (and all snapshot/source data) is never selected.
 */
export type AnalysisHistoryProjection = {
  id: string;
  repositoryOwner: string;
  repositoryName: string;
  status: AnalysisStatus;
  stage: AnalysisStage;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  hasResult: boolean;
  analysisStatus: string | null;
  resultIsObject: boolean;
  scoreShapeValid: boolean;
  scoreValueRaw: string | null;
  scoreMaxRaw: string | null;
  findingsIsArray: boolean;
  findingCount: number | null;
};

export type AnalysisHistoryAnalysisSummary = {
  status: "completed" | "failed" | "not_run" | "unknown";
  scoreValue: number | null;
  scoreMax: number | null;
  findingCount: number | null;
};

export type AnalysisHistoryItemDto = {
  id: string;
  repositoryOwner: string;
  repositoryName: string;
  fullName: string;
  status: AnalysisStatus;
  stage: AnalysisStage;
  error: AnalysisReportError | null;
  analysis: AnalysisHistoryAnalysisSummary;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type AnalysisHistoryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

export type AnalysisHistoryResponse = {
  reports: AnalysisHistoryItemDto[];
  pagination: AnalysisHistoryPagination;
  filters: {
    query: string;
    status: AnalysisHistoryStatusFilter;
    sort: AnalysisHistorySort;
  };
};

export type AnalysisHistoryPageDto = AnalysisHistoryResponse & {
  hasAnyReports: boolean;
};

export type DashboardSummaryDto = {
  totalReports: number;
  ingestionCompleted: number;
  analysesCompleted: number;
  inProgress: number;
  ingestionFailed: number;
};

export type DashboardPageData = {
  hasSession: boolean;
  summary: DashboardSummaryDto;
  recentReports: AnalysisHistoryItemDto[];
};
