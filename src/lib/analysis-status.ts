import type { AnalysisStage, AnalysisStatus } from "@/types/analysis";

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
