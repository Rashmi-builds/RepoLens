import { ANALYZER_VERSION } from "@/server/analysis";
import { AI_PROMPT_VERSION } from "@/server/ai/prompt";
import {
  AI_INSIGHTS_SCHEMA_VERSION,
  type CompletedAiInsights,
  type FailedAiInsights,
  type ModelAiInsightsOutput,
} from "@/types/ai-insights";

export function makeModelOutput(
  findingIds: string[] = ["finding-1"],
  overrides: Partial<ModelAiInsightsOutput> = {},
): ModelAiInsightsOutput {
  return {
    summary: "The deterministic rules matched a small set of reviewable findings.",
    explanations: findingIds.map((findingId, index) => ({
      findingId,
      explanation: `Explanation ${index + 1} for ${findingId}.`,
      whyItMatters: `Why ${findingId} matters.`,
      suggestedAction: `Review and address ${findingId}.`,
    })),
    limitations: ["Only the supplied deterministic findings were explained."],
    ...overrides,
  };
}

export function makeCompletedAiInsights(
  overrides: Partial<CompletedAiInsights> = {},
): CompletedAiInsights {
  const findingId = overrides.explanations?.[0]?.findingId ?? "finding-1";
  return {
    status: "completed",
    schemaVersion: AI_INSIGHTS_SCHEMA_VERSION,
    analyzerVersion: ANALYZER_VERSION,
    provider: "ollama",
    model: "llama3.2:3b",
    promptVersion: AI_PROMPT_VERSION,
    generatedAt: "2026-01-01T00:00:00.000Z",
    summary: makeModelOutput([findingId]).summary,
    explanations: makeModelOutput([findingId]).explanations,
    limitations: makeModelOutput([findingId]).limitations,
    ...overrides,
  };
}

export function makeFailedAiInsights(overrides: Partial<FailedAiInsights> = {}): FailedAiInsights {
  return {
    status: "failed",
    schemaVersion: AI_INSIGHTS_SCHEMA_VERSION,
    analyzerVersion: ANALYZER_VERSION,
    provider: "ollama",
    model: "llama3.2:3b",
    promptVersion: AI_PROMPT_VERSION,
    failedAt: "2026-01-01T00:00:00.000Z",
    error: {
      code: "AI_RATE_LIMITED",
      message: "The AI provider's free-tier rate limit was reached. Wait a little and try again.",
      retryable: true,
    },
    ...overrides,
  };
}
