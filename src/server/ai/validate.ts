import { AI_MAX_CONTEXT_FINDINGS, type ModelAiInsightsOutput } from "@/types/ai-insights";
import { modelAiInsightsOutputSchema } from "@/server/ai/schema";

export type AiOutputValidationResult =
  | { ok: true; data: ModelAiInsightsOutput }
  | { ok: false; reason: "schema" | "unknown_finding" | "duplicate_finding" };

export function validateAiInsightsOutput(
  value: unknown,
  allowedFindingIds: ReadonlySet<string>,
): AiOutputValidationResult {
  const parsed = modelAiInsightsOutputSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, reason: "schema" };
  }

  const seen = new Set<string>();
  for (const explanation of parsed.data.explanations) {
    if (!allowedFindingIds.has(explanation.findingId)) {
      return { ok: false, reason: "unknown_finding" };
    }
    if (seen.has(explanation.findingId)) {
      return { ok: false, reason: "duplicate_finding" };
    }
    seen.add(explanation.findingId);
  }

  return { ok: true, data: parsed.data };
}

export function allowedFindingIdsFromContext(
  findings: ReadonlyArray<{ findingId: string }>,
): Set<string> {
  return new Set(findings.slice(0, AI_MAX_CONTEXT_FINDINGS).map((finding) => finding.findingId));
}
