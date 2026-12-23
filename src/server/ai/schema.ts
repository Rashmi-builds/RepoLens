import { z } from "zod";

import {
  AI_INSIGHTS_ERROR_CODES,
  AI_INSIGHTS_SCHEMA_VERSION,
  AI_MAX_EXPLANATIONS,
  AI_PROVIDERS,
  type StoredAiInsights,
} from "@/types/ai-insights";

const boundedText = (max: number) => z.string().trim().min(1).max(max);

const explanationSchema = z
  .object({
    findingId: z.string().trim().min(1).max(300),
    explanation: boundedText(1200),
    whyItMatters: boundedText(800),
    suggestedAction: boundedText(1000),
  })
  .strict();

export const modelAiInsightsOutputSchema = z
  .object({
    summary: boundedText(1200),
    explanations: z.array(explanationSchema).min(1).max(AI_MAX_EXPLANATIONS),
    limitations: z.array(boundedText(400)).max(8),
  })
  .strict();

const completedAiInsightsSchema = z
  .object({
    status: z.literal("completed"),
    schemaVersion: z.literal(AI_INSIGHTS_SCHEMA_VERSION),
    analyzerVersion: boundedText(100),
    provider: z.enum(AI_PROVIDERS),
    model: boundedText(200),
    promptVersion: boundedText(100),
    generatedAt: z.iso.datetime(),
    summary: boundedText(1200),
    explanations: z.array(explanationSchema).min(1).max(AI_MAX_EXPLANATIONS),
    limitations: z.array(boundedText(400)).max(8),
  })
  .strict();

const failedAiInsightsSchema = z
  .object({
    status: z.literal("failed"),
    schemaVersion: z.literal(AI_INSIGHTS_SCHEMA_VERSION),
    analyzerVersion: boundedText(100),
    provider: z.enum(AI_PROVIDERS),
    model: boundedText(200),
    promptVersion: boundedText(100),
    failedAt: z.iso.datetime(),
    error: z
      .object({
        code: z.enum(AI_INSIGHTS_ERROR_CODES),
        message: boundedText(500),
        retryable: z.boolean(),
      })
      .strict(),
  })
  .strict();

export const storedAiInsightsSchema: z.ZodType<StoredAiInsights> = z.discriminatedUnion("status", [
  completedAiInsightsSchema,
  failedAiInsightsSchema,
]);

export function parseStoredAiInsights(value: unknown): StoredAiInsights | null {
  if (value === null || value === undefined) return null;
  const parsed = storedAiInsightsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
