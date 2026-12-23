"use server";

import { revalidatePath } from "next/cache";

import { getExistingSessionId, isUuid } from "@/server/http/session";
import { generateAiInsightsForReport } from "@/server/services/ai-insights";
import { runDeterministicAnalysisForReport } from "@/server/services/report-analysis";

export async function runDeterministicAnalysisAction(formData: FormData): Promise<void> {
  const reportId = formData.get("reportId");
  if (typeof reportId !== "string" || !isUuid(reportId)) return;

  const sessionId = await getExistingSessionId();
  if (!sessionId) return;

  const result = await runDeterministicAnalysisForReport(reportId, sessionId);
  if (result) revalidatePath(`/report/${reportId}`);
}

export async function generateAiInsightsAction(formData: FormData): Promise<void> {
  const reportId = formData.get("reportId");
  if (typeof reportId !== "string" || !isUuid(reportId)) return;

  const sessionId = await getExistingSessionId();
  if (!sessionId) return;

  const result = await generateAiInsightsForReport(reportId, sessionId);
  if (result) revalidatePath(`/report/${reportId}`);
}
