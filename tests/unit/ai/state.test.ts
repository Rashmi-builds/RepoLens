import { describe, expect, it } from "vitest";

import { analyzeSnapshot } from "@/server/analysis";
import type { AiConfigResolution } from "@/server/ai/config";
import { AI_PROMPT_VERSION } from "@/server/ai/prompt";
import { resolveAiInsightsState } from "@/server/ai/state";
import type { ReportAnalysisState } from "@/types/report-analysis";
import { makeCompletedAiInsights, makeFailedAiInsights } from "../../fixtures/ai/insights";
import { makeNextAppSnapshot } from "../../fixtures/snapshots/next-app";

const RESULT = analyzeSnapshot(makeNextAppSnapshot());
const COMPLETED: ReportAnalysisState = { status: "completed", result: RESULT };

function noFindingsAnalysis(): ReportAnalysisState {
  return { status: "completed", result: { ...RESULT, findings: [] } };
}

function ollamaConfig(): AiConfigResolution {
  return {
    status: "configured",
    config: {
      provider: "ollama",
      model: "llama3.2:3b",
      baseUrl: "http://localhost:11434",
      chatCompletionsUrl: "http://localhost:11434/v1/chat/completions",
    },
  };
}

function googleConfig(): AiConfigResolution {
  return {
    status: "configured",
    config: {
      provider: "google",
      model: "free-model",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      chatCompletionsUrl:
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: "SECRET_TEST_API_KEY",
    },
  };
}

const AVAILABLE = { status: "available" } as const;
const UNAVAILABLE = { status: "unavailable", message: "Local model unavailable." } as const;

describe("resolveAiInsightsState", () => {
  it("returns not_available until deterministic analysis is completed", () => {
    for (const analysis of [
      { status: "not_run" } as const,
      { status: "failed", message: "Safe failure." } as const,
    ]) {
      expect(
        resolveAiInsightsState({
          analysis,
          config: ollamaConfig(),
          stored: null,
          providerAvailability: AVAILABLE,
        }),
      ).toMatchObject({ status: "not_available" });
    }
  });

  it("returns no_findings before configuration checks so no provider call is needed", () => {
    expect(
      resolveAiInsightsState({
        analysis: noFindingsAnalysis(),
        config: { status: "not_configured", message: "Not configured." },
        stored: null,
        providerAvailability: AVAILABLE,
      }),
    ).toMatchObject({ status: "no_findings" });
  });

  it("surfaces not_configured and misconfigured without leaking values", () => {
    expect(
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: { status: "not_configured", message: "Set up free local Ollama." },
        stored: null,
        providerAvailability: AVAILABLE,
      }),
    ).toEqual({ status: "not_configured", message: "Set up free local Ollama." });

    expect(
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: { status: "misconfigured", message: "Fix AI configuration." },
        stored: null,
        providerAvailability: AVAILABLE,
      }),
    ).toEqual({ status: "misconfigured", message: "Fix AI configuration." });
  });

  it("offers generation when configured and available", () => {
    const state = resolveAiInsightsState({
      analysis: COMPLETED,
      config: ollamaConfig(),
      stored: null,
      providerAvailability: AVAILABLE,
    });

    expect(state).toMatchObject({
      status: "available",
      provider: "ollama",
      model: "llama3.2:3b",
      providerLabel: "Ollama (local)",
    });
    if (state.status === "available") {
      expect(state.message).toMatch(/Ollama is ready/i);
      expect(state.message).toMatch(/source code is never sent/i);
    }
  });

  it("never exposes an API key in any page-facing state", () => {
    const states = [
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: googleConfig(),
        stored: null,
        providerAvailability: AVAILABLE,
      }),
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: googleConfig(),
        stored: makeCompletedAiInsights({ provider: "google", model: "old-model" }),
        providerAvailability: AVAILABLE,
      }),
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: googleConfig(),
        stored: makeFailedAiInsights({ provider: "google", model: "free-model" }),
        providerAvailability: AVAILABLE,
      }),
    ];

    for (const state of states) {
      expect(JSON.stringify(state)).not.toContain("SECRET_TEST_API_KEY");
    }
  });

  it("returns unavailable when the local model cannot run", () => {
    const state = resolveAiInsightsState({
      analysis: COMPLETED,
      config: ollamaConfig(),
      stored: null,
      providerAvailability: {
        status: "unavailable",
        message: "Ollama is not reachable at http://localhost:11434.",
      },
    });

    expect(state).toEqual({
      status: "unavailable",
      provider: "ollama",
      model: "llama3.2:3b",
      providerLabel: "Ollama (local)",
      message: "Ollama is not reachable at http://localhost:11434.",
    });
  });

  it("shows matching completed insights from cache even when Ollama is currently unavailable", () => {
    const stored = makeCompletedAiInsights();

    const state = resolveAiInsightsState({
      analysis: COMPLETED,
      config: ollamaConfig(),
      stored,
      providerAvailability: UNAVAILABLE,
    });

    expect(state).toEqual({ status: "completed", insights: stored });
  });

  it("marks completed insights stale when analyzer, prompt, provider, or model changes", () => {
    const variants = [
      makeCompletedAiInsights({ analyzerVersion: "0.0.1" }),
      makeCompletedAiInsights({ promptVersion: "0.0.1" }),
      makeCompletedAiInsights({ provider: "google", model: "free-model" }),
      makeCompletedAiInsights({ model: "older-model" }),
    ];

    for (const stored of variants) {
      const state = resolveAiInsightsState({
        analysis: COMPLETED,
        config: ollamaConfig(),
        stored,
        providerAvailability: AVAILABLE,
      });
      expect(state.status).toBe("stale");
      if (state.status === "stale") {
        expect(state.insights).toEqual(stored);
        expect(state.canRegenerate).toBe(true);
        expect(state.message).toMatch(/Regenerate/i);
      }
    }

    const unavailable = resolveAiInsightsState({
      analysis: COMPLETED,
      config: ollamaConfig(),
      stored: variants[3] ?? null,
      providerAvailability: UNAVAILABLE,
    });
    expect(unavailable.status).toBe("unavailable");
  });

  it("keeps stored completed insights visible when provider configuration is removed", () => {
    const stored = makeCompletedAiInsights();
    for (const config of [
      { status: "not_configured", message: "Set up free local Ollama." },
      { status: "misconfigured", message: "Fix AI configuration." },
    ] as const) {
      expect(
        resolveAiInsightsState({
          analysis: COMPLETED,
          config,
          stored,
          providerAvailability: UNAVAILABLE,
        }),
      ).toEqual({ status: "completed", insights: stored });
    }
  });

  it("shows stored insights without regeneration when config is missing and analyzer/prompt is stale", () => {
    for (const overrides of [{ analyzerVersion: "0.0.1" }, { promptVersion: "0.0.1" }]) {
      const stored = makeCompletedAiInsights(overrides);
      for (const config of [
        { status: "not_configured", message: "Set up free local Ollama." },
        { status: "misconfigured", message: "Fix AI configuration." },
      ] as const) {
        const state = resolveAiInsightsState({
          analysis: COMPLETED,
          config,
          stored,
          providerAvailability: AVAILABLE,
        });

        expect(state).toMatchObject({
          status: "stale",
          insights: stored,
          canRegenerate: false,
        });
        if (state.status === "stale") {
          expect(state.message).toMatch(/Restore AI settings/i);
        }
      }
    }
  });

  it("does not keep a stored failed state over missing configuration", () => {
    expect(
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: { status: "not_configured", message: "Set up free local Ollama." },
        stored: makeFailedAiInsights(),
        providerAvailability: AVAILABLE,
      }),
    ).toEqual({ status: "not_configured", message: "Set up free local Ollama." });
  });

  it("shows a matching failed state with retry guidance and treats mismatches as fresh", () => {
    const failed = makeFailedAiInsights();
    const state = resolveAiInsightsState({
      analysis: COMPLETED,
      config: ollamaConfig(),
      stored: failed,
      providerAvailability: AVAILABLE,
    });

    expect(state).toMatchObject({
      status: "failed",
      message: failed.error.message,
      canRetry: true,
      providerLabel: "Ollama (local)",
    });

    const nonRetryable = makeFailedAiInsights({
      error: { code: "AI_AUTH_FAILED", message: "Key rejected.", retryable: false },
    });
    expect(
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: ollamaConfig(),
        stored: nonRetryable,
        providerAvailability: AVAILABLE,
      }),
    ).toMatchObject({ status: "failed", canRetry: false });

    const mismatch = makeFailedAiInsights({
      analyzerVersion: "0.0.1",
      promptVersion: AI_PROMPT_VERSION,
    });
    expect(
      resolveAiInsightsState({
        analysis: COMPLETED,
        config: ollamaConfig(),
        stored: mismatch,
        providerAvailability: AVAILABLE,
      }),
    ).toMatchObject({ status: "available" });
  });
});
