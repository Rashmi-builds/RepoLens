import type { AnalysisStage, AnalysisStatus } from "@/types/analysis";

const RETRYABLE_ANALYSIS_ERROR_CODES: ReadonlySet<string> = new Set([
  "GITHUB_RATE_LIMITED",
  "GITHUB_UNAVAILABLE",
  "GITHUB_TIMEOUT",
  "DATABASE_UNAVAILABLE",
  "INGESTION_STALE",
  "INTERNAL_ERROR",
]);

export const ANALYSIS_STAGE_LABELS: Record<AnalysisStage, string> = {
  queued: "Queued for analysis…",
  fetching_repository: "Fetching repository details from GitHub…",
  downloading_archive: "Downloading the repository archive…",
  extracting_sources: "Inspecting files safely in memory…",
  saving_snapshot: "Saving the repository snapshot…",
  analyzing: "Analyzing the stored repository snapshot…",
  completed: "Repository analysis complete",
};

export function isActiveAnalysisStatus(status: AnalysisStatus): boolean {
  return status === "queued" || status === "processing";
}

export function isRetryableAnalysisErrorCode(code: string): boolean {
  return RETRYABLE_ANALYSIS_ERROR_CODES.has(code);
}
