import { describe, expect, it } from "vitest";

import { allowedFindingIdsFromContext, validateAiInsightsOutput } from "@/server/ai/validate";
import { makeModelOutput } from "../../fixtures/ai/insights";

const ALLOWED = new Set(["finding-1", "finding-2"]);

describe("validateAiInsightsOutput", () => {
  it("accepts valid output that references supplied finding IDs", () => {
    const result = validateAiInsightsOutput(makeModelOutput(["finding-1", "finding-2"]), ALLOWED);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.explanations.map((item) => item.findingId)).toEqual([
        "finding-1",
        "finding-2",
      ]);
    }
  });

  it("rejects unknown finding IDs", () => {
    const result = validateAiInsightsOutput(makeModelOutput(["finding-1", "invented"]), ALLOWED);
    expect(result).toEqual({ ok: false, reason: "unknown_finding" });
  });

  it("rejects duplicate finding IDs", () => {
    const result = validateAiInsightsOutput(makeModelOutput(["finding-1", "finding-1"]), ALLOWED);
    expect(result).toEqual({ ok: false, reason: "duplicate_finding" });
  });

  it("rejects extra fields, empty explanations, and invalid shapes", () => {
    expect(
      validateAiInsightsOutput({ ...makeModelOutput(["finding-1"]), score: 100 }, ALLOWED),
    ).toEqual({ ok: false, reason: "schema" });
    expect(validateAiInsightsOutput(makeModelOutput([]), ALLOWED)).toEqual({
      ok: false,
      reason: "schema",
    });
    expect(validateAiInsightsOutput({ broken: true }, ALLOWED)).toEqual({
      ok: false,
      reason: "schema",
    });
  });

  it("derives allowed IDs from at most the 10 supplied findings", () => {
    const findings = Array.from({ length: 12 }, (_, index) => ({ findingId: `f-${index}` }));
    const allowed = allowedFindingIdsFromContext(findings);
    expect(allowed.size).toBe(10);
    expect(allowed.has("f-9")).toBe(true);
    expect(allowed.has("f-10")).toBe(false);
  });
});
