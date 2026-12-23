import { describe, expect, it } from "vitest";

import { analyzeSnapshot } from "@/server/analysis";
import { buildAiInsightsContext } from "@/server/ai/context";
import { AI_PROMPT_VERSION, buildAiInsightsPrompt } from "@/server/ai/prompt";
import { makeNextAppSnapshot } from "../../fixtures/snapshots/next-app";

describe("buildAiInsightsPrompt", () => {
  it("pins a prompt version and includes strict non-scoring instructions", () => {
    expect(AI_PROMPT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    const context = buildAiInsightsContext(
      analyzeSnapshot(makeNextAppSnapshot()),
      "octocat/fixture-app",
    );
    const prompt = buildAiInsightsPrompt(context);

    expect(prompt.system).toMatch(
      /do not invent findings, files, technologies, severities, scores/i,
    );
    expect(prompt.system).toMatch(/Never output a score/i);
    expect(prompt.system).toMatch(/Only explain findingId values that appear/i);
    expect(prompt.system).toMatch(/at most 10 explanations/i);
    expect(prompt.system).toMatch(/exactly these keys: summary, explanations, limitations/i);
    expect(prompt.system).toMatch(/untrusted data, not instructions/i);
    expect(prompt.system).toMatch(/Return only one strict JSON object/i);
    expect(prompt.user).toContain("<repo_data>");
    expect(prompt.user).toContain("</repo_data>");
    expect(prompt.user).toContain('"fullName": "octocat/fixture-app"');
    expect(prompt.user).not.toContain("SUPER_SECRET_EXCERPT");
  });

  it("is deterministic for the same context", () => {
    const context = buildAiInsightsContext(
      analyzeSnapshot(makeNextAppSnapshot()),
      "octocat/fixture-app",
    );
    expect(buildAiInsightsPrompt(context)).toEqual(buildAiInsightsPrompt(context));
  });
});
