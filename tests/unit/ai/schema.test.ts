import { describe, expect, it } from "vitest";

import {
  parseStoredAiInsights,
  storedAiInsightsSchema,
  modelAiInsightsOutputSchema,
} from "@/server/ai/schema";
import {
  makeCompletedAiInsights,
  makeFailedAiInsights,
  makeModelOutput,
} from "../../fixtures/ai/insights";

describe("AI output and stored schemas", () => {
  it("accepts a valid strict model output and stored states", () => {
    expect(modelAiInsightsOutputSchema.safeParse(makeModelOutput(["finding-1"])).success).toBe(
      true,
    );
    expect(storedAiInsightsSchema.safeParse(makeCompletedAiInsights()).success).toBe(true);
    expect(storedAiInsightsSchema.safeParse(makeFailedAiInsights()).success).toBe(true);
  });

  it("rejects extra fields such as score or invented findings", () => {
    expect(modelAiInsightsOutputSchema.safeParse({ ...makeModelOutput(), score: 99 }).success).toBe(
      false,
    );
    expect(
      modelAiInsightsOutputSchema.safeParse({ ...makeModelOutput(), findings: [] }).success,
    ).toBe(false);
    expect(
      modelAiInsightsOutputSchema.safeParse({
        ...makeModelOutput(),
        explanations: [{ ...makeModelOutput().explanations[0], severity: "critical" }],
      }).success,
    ).toBe(false);
  });

  it("enforces explanation count and bounded text lengths", () => {
    expect(modelAiInsightsOutputSchema.safeParse(makeModelOutput([])).success).toBe(false);
    expect(
      modelAiInsightsOutputSchema.safeParse(
        makeModelOutput(Array.from({ length: 11 }, (_, index) => `finding-${index}`)),
      ).success,
    ).toBe(false);
    expect(
      modelAiInsightsOutputSchema.safeParse(makeModelOutput(["finding-1"], { summary: "" }))
        .success,
    ).toBe(false);
    expect(
      modelAiInsightsOutputSchema.safeParse(
        makeModelOutput(["finding-1"], { summary: "x".repeat(1201) }),
      ).success,
    ).toBe(false);
    expect(
      modelAiInsightsOutputSchema.safeParse(
        makeModelOutput(["finding-1"], {
          limitations: Array.from({ length: 9 }, (_, index) => `limit ${index}`),
        }),
      ).success,
    ).toBe(false);
  });

  it("rejects invalid stored metadata and extra stored fields", () => {
    expect(
      storedAiInsightsSchema.safeParse({ ...makeCompletedAiInsights(), score: 100 }).success,
    ).toBe(false);
    expect(
      storedAiInsightsSchema.safeParse({ ...makeCompletedAiInsights(), generatedAt: "not-a-date" })
        .success,
    ).toBe(false);
    expect(
      storedAiInsightsSchema.safeParse({
        ...makeFailedAiInsights(),
        error: { code: "NOT_A_REAL_CODE", message: "Safe.", retryable: true },
      }).success,
    ).toBe(false);
  });

  it("parses valid stored payloads and returns null for missing or corrupt data", () => {
    const failed = makeFailedAiInsights();
    expect(parseStoredAiInsights(failed)).toEqual(failed);
    expect(parseStoredAiInsights(null)).toBeNull();
    expect(parseStoredAiInsights(undefined)).toBeNull();
    expect(parseStoredAiInsights({ broken: true })).toBeNull();
  });
});
