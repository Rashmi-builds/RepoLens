import { beforeEach, describe, expect, it, vi } from "vitest";

import { analyzeSnapshot, ANALYZER_VERSION } from "@/server/analysis";
import { AI_PROMPT_VERSION } from "@/server/ai/prompt";
import type { AnalysisReportDetailRow } from "@/server/db/queries";
import type { ReportAnalysisState } from "@/types/report-analysis";
import {
  makeCompletedAiInsights,
  makeFailedAiInsights,
  makeModelOutput,
} from "../fixtures/ai/insights";
import { makeNextAppSnapshot } from "../fixtures/snapshots/next-app";

const queryMocks = vi.hoisted(() => ({
  getAnalysisReportDetailForSession: vi.fn(),
  updateAnalysisReport: vi.fn(),
}));

const errorMocks = vi.hoisted(() => ({
  logServerError: vi.fn(),
  toAppError: vi.fn((error: unknown) => ({
    status: 500,
    code: "INTERNAL_ERROR",
    message: error instanceof Error ? error.message : "Internal error",
    retryable: true,
  })),
}));

const aiMocks = vi.hoisted(() => ({
  resolveAiConfig: vi.fn(),
  checkOllamaAvailability: vi.fn(),
  requestAiStructuredOutput: vi.fn(),
}));

vi.mock("@/server/db/queries", () => queryMocks);
vi.mock("@/server/http/errors", () => errorMocks);
vi.mock("@/server/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai")>();
  return {
    ...actual,
    resolveAiConfig: aiMocks.resolveAiConfig,
    checkOllamaAvailability: aiMocks.checkOllamaAvailability,
    requestAiStructuredOutput: aiMocks.requestAiStructuredOutput,
  };
});

import {
  AiProviderRequestError,
  type AiConfigResolution,
  type ConfiguredAiProvider,
} from "@/server/ai";
import {
  generateAiInsightsForReport,
  getReportAiInsightsState,
} from "@/server/services/ai-insights";

const RESULT = analyzeSnapshot(makeNextAppSnapshot());
const ANALYSIS_STATE: ReportAnalysisState = { status: "completed", result: RESULT };

function firstFindingId(): string {
  const finding = RESULT.findings[0];
  if (!finding) throw new Error("Fixture analysis must include at least one finding.");
  return finding.id;
}

function ollamaConfig(): ConfiguredAiProvider {
  return {
    provider: "ollama",
    model: "llama3.2:3b",
    baseUrl: "http://localhost:11434",
    chatCompletionsUrl: "http://localhost:11434/v1/chat/completions",
  };
}

function configuredOllama(): AiConfigResolution {
  return { status: "configured", config: ollamaConfig() };
}

function configuredCloud(): AiConfigResolution {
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

function validRawOutput() {
  return makeModelOutput([firstFindingId()]);
}

function makeReportRow(overrides: Partial<AnalysisReportDetailRow> = {}): AnalysisReportDetailRow {
  return {
    id: "report-1",
    repositoryId: "repository-1",
    snapshotId: "snapshot-1",
    repositoryOwner: "octocat",
    repositoryName: "fixture-app",
    status: "completed",
    stage: "completed",
    errorCode: null,
    errorMessage: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    startedAt: new Date("2026-01-01T00:00:00.000Z"),
    completedAt: new Date("2026-01-01T00:00:00.000Z"),
    result: RESULT,
    analyzerVersion: ANALYZER_VERSION,
    aiModel: null,
    promptVersion: null,
    aiInsights: null,
    ...overrides,
  };
}

describe("generateAiInsightsForReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    aiMocks.resolveAiConfig.mockReturnValue(configuredOllama());
    aiMocks.checkOllamaAvailability.mockResolvedValue({ available: true });
    aiMocks.requestAiStructuredOutput.mockResolvedValue(validRawOutput());
    queryMocks.updateAnalysisReport.mockResolvedValue(undefined);
  });

  it("does nothing for unauthorized, missing, active, or analytically ineligible reports", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(undefined);
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toBeNull();

    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(
      makeReportRow({ result: null, analyzerVersion: null }),
    );
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toBeNull();

    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(
      makeReportRow({
        result: {
          status: "failed",
          schemaVersion: 1,
          analyzerVersion: ANALYZER_VERSION,
          error: { code: "ANALYSIS_FAILED", message: "Safe failure." },
        },
        analyzerVersion: ANALYZER_VERSION,
      }),
    );
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toBeNull();

    queryMocks.getAnalysisReportDetailForSession.mockResolvedValueOnce(
      makeReportRow({ status: "processing", stage: "analyzing" }),
    );
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toBeNull();

    expect(queryMocks.getAnalysisReportDetailForSession).toHaveBeenCalledWith(
      "report-1",
      "session-1",
    );
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("returns no_findings without calling the provider or mutating the report", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(
      makeReportRow({ result: { ...RESULT, findings: [] } }),
    );

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state).toMatchObject({ status: "no_findings" });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("returns configuration states without provider calls or database updates", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());

    aiMocks.resolveAiConfig.mockReturnValueOnce({
      status: "not_configured",
      message: "Set up free local Ollama.",
    });
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toEqual({
      status: "not_configured",
      message: "Set up free local Ollama.",
    });

    aiMocks.resolveAiConfig.mockReturnValueOnce({
      status: "misconfigured",
      message: "Fix AI settings.",
    });
    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toEqual({
      status: "misconfigured",
      message: "Fix AI settings.",
    });

    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("returns stored completed insights without a provider call when config is removed", async () => {
    const cached = makeCompletedAiInsights({
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
      explanations: makeModelOutput([firstFindingId()]).explanations,
    });
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(
      makeReportRow({ aiInsights: cached }),
    );
    aiMocks.resolveAiConfig.mockReturnValue({
      status: "not_configured",
      message: "Set up free local Ollama.",
    });

    await expect(generateAiInsightsForReport("report-1", "session-1")).resolves.toEqual({
      status: "completed",
      insights: cached,
    });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("shows Ollama as unavailable before generation when the local model preflight fails", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    aiMocks.checkOllamaAvailability.mockResolvedValue({
      available: false,
      code: "OLLAMA_UNREACHABLE",
      message: "Ollama is not reachable at http://localhost:11434.",
    });

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state).toEqual({
      status: "unavailable",
      provider: "ollama",
      model: "llama3.2:3b",
      providerLabel: "Ollama (local)",
      message: "Ollama is not reachable at http://localhost:11434.",
    });
    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledWith("llama3.2:3b");
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("persists valid insights with model and prompt metadata without touching deterministic fields", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state?.status).toBe("completed");
    if (state?.status !== "completed") throw new Error("Expected completed AI state.");
    expect(state.insights).toMatchObject({
      status: "completed",
      schemaVersion: 1,
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
      summary: validRawOutput().summary,
      explanations: validRawOutput().explanations,
      limitations: validRawOutput().limitations,
    });
    expect(Number.isNaN(Date.parse(state.insights.generatedAt))).toBe(false);

    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledWith("llama3.2:3b");
    expect(aiMocks.requestAiStructuredOutput).toHaveBeenCalledTimes(1);
    const [providerConfig, prompt] = aiMocks.requestAiStructuredOutput.mock.calls[0] as [
      ConfiguredAiProvider,
      { system: string; user: string },
    ];
    expect(providerConfig).toEqual(ollamaConfig());
    expect(prompt.system).toMatch(/Never output a score/i);
    expect(prompt.user).toContain(firstFindingId());
    expect(prompt.user).not.toContain("SUPER_SECRET");
    expect(prompt.user).not.toContain('"excerpt"');

    expect(queryMocks.updateAnalysisReport).toHaveBeenCalledTimes(1);
    const [reportId, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(reportId).toBe("report-1");
    expect(patch).toEqual({
      aiInsights: state.insights,
      aiModel: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
    });
    expect(patch).not.toHaveProperty("result");
    expect(patch).not.toHaveProperty("analyzerVersion");
    expect(patch).not.toHaveProperty("status");
  });

  it("skips the Ollama preflight for cloud providers and never exposes the API key in stored data", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    aiMocks.resolveAiConfig.mockReturnValue(configuredCloud());

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state?.status).toBe("completed");
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).toHaveBeenCalledTimes(1);
    const [config] = aiMocks.requestAiStructuredOutput.mock.calls[0] as [ConfiguredAiProvider];
    expect(config.provider).toBe("google");
    expect(config.apiKey).toBe("SECRET_TEST_API_KEY");

    const [, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(JSON.stringify(state)).not.toContain("SECRET_TEST_API_KEY");
    expect(JSON.stringify(patch)).not.toContain("SECRET_TEST_API_KEY");
  });

  it("returns a current cached completed result without calling the provider or updating the report", async () => {
    const cached = makeCompletedAiInsights({
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
    });
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(
      makeReportRow({
        aiInsights: cached,
        aiModel: cached.model,
        promptVersion: cached.promptVersion,
      }),
    );

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state).toEqual({ status: "completed", insights: cached });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("regenerates stale cached insights for a changed analyzer or model", async () => {
    const stale = makeCompletedAiInsights({
      analyzerVersion: "0.0.1",
      provider: "ollama",
      model: "old-model",
      promptVersion: AI_PROMPT_VERSION,
    });
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(
      makeReportRow({ aiInsights: stale }),
    );

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state?.status).toBe("completed");
    if (state?.status === "completed") {
      expect(state.insights.model).toBe("llama3.2:3b");
      expect(state.insights.analyzerVersion).toBe(ANALYZER_VERSION);
    }
    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledTimes(1);
    expect(aiMocks.requestAiStructuredOutput).toHaveBeenCalledTimes(1);
    expect(queryMocks.updateAnalysisReport).toHaveBeenCalledTimes(1);
  });

  it("persists a safe failed state after a provider error while preserving deterministic fields", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    aiMocks.requestAiStructuredOutput.mockRejectedValue(
      new AiProviderRequestError({
        code: "AI_RATE_LIMITED",
        message: "The free-tier rate limit was reached. Wait and try again.",
        retryable: true,
      }),
    );

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state).toMatchObject({
      status: "failed",
      message: "The free-tier rate limit was reached. Wait and try again.",
      canRetry: true,
      providerLabel: "Ollama (local)",
    });
    expect(queryMocks.updateAnalysisReport).toHaveBeenCalledTimes(1);
    const [reportId, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(reportId).toBe("report-1");
    const failed = patch.aiInsights as Record<string, unknown>;
    expect(failed).toMatchObject({
      status: "failed",
      schemaVersion: 1,
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
      error: {
        code: "AI_RATE_LIMITED",
        message: "The free-tier rate limit was reached. Wait and try again.",
        retryable: true,
      },
    });
    expect(Number.isNaN(Date.parse(String(failed.failedAt)))).toBe(false);
    expect(patch).not.toHaveProperty("aiModel");
    expect(patch).not.toHaveProperty("promptVersion");
    expect(patch).not.toHaveProperty("result");
    expect(patch).not.toHaveProperty("analyzerVersion");
    expect(errorMocks.logServerError).toHaveBeenCalled();
  });

  it("maps unexpected errors to a safe failed state without storing raw messages", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    aiMocks.requestAiStructuredOutput.mockRejectedValue(new Error("SECRET_RAW_PROVIDER_DETAILS"));

    const state = await generateAiInsightsForReport("report-1", "session-1");

    expect(state?.status).toBe("failed");
    if (state?.status === "failed") {
      expect(state.insights.error.code).toBe("AI_UNEXPECTED_ERROR");
      expect(state.message).not.toContain("SECRET_RAW_PROVIDER_DETAILS");
    }
    const [, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(JSON.stringify(patch)).not.toContain("SECRET_RAW_PROVIDER_DETAILS");
  });

  it.each([
    [
      "an extra score field",
      { ...makeModelOutput([firstFindingId()]), score: 100 },
      "could not be verified",
    ],
    ["an invented finding ID", makeModelOutput(["invented-finding-id"]), "could not be verified"],
  ] as const)(
    "rejects model output with %s and persists a safe failed state",
    async (_label, invalidOutput, expectedMessage) => {
      queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
      aiMocks.requestAiStructuredOutput.mockResolvedValue(invalidOutput);

      const state = await generateAiInsightsForReport("report-1", "session-1");

      expect(state?.status).toBe("failed");
      if (state?.status === "failed") {
        expect(state.insights.error.code).toBe("AI_OUTPUT_INVALID");
        expect(state.canRetry).toBe(true);
        expect(state.message).toMatch(new RegExp(expectedMessage, "i"));
        expect(state.message).not.toContain("invented-finding-id");
      }
      const [, patch] = queryMocks.updateAnalysisReport.mock.calls[0] as [
        string,
        Record<string, unknown>,
      ];
      expect(patch.aiInsights).toMatchObject({
        status: "failed",
        error: { code: "AI_OUTPUT_INVALID", retryable: true },
      });
      expect(patch).not.toHaveProperty("aiModel");
      expect(patch).not.toHaveProperty("promptVersion");
      expect(JSON.stringify(patch)).not.toContain("invented-finding-id");
    },
  );

  it("deduplicates concurrent requests for the same report and session", async () => {
    queryMocks.getAnalysisReportDetailForSession.mockResolvedValue(makeReportRow());
    let resolveRequest: ((value: unknown) => void) | undefined;
    const deferred = new Promise<unknown>((resolve) => {
      resolveRequest = resolve;
    });
    aiMocks.requestAiStructuredOutput.mockReturnValue(deferred);

    const first = generateAiInsightsForReport("report-1", "session-1");
    const second = generateAiInsightsForReport("report-1", "session-1");

    await vi.waitFor(() => {
      expect(aiMocks.requestAiStructuredOutput).toHaveBeenCalledTimes(1);
    });
    resolveRequest?.(validRawOutput());
    const [firstState, secondState] = await Promise.all([first, second]);

    expect(firstState?.status).toBe("completed");
    expect(secondState?.status).toBe("completed");
    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledTimes(1);
    expect(aiMocks.requestAiStructuredOutput).toHaveBeenCalledTimes(1);
    expect(queryMocks.updateAnalysisReport).toHaveBeenCalledTimes(1);
  });
});

describe("getReportAiInsightsState", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    aiMocks.resolveAiConfig.mockReturnValue(configuredOllama());
    aiMocks.checkOllamaAvailability.mockResolvedValue({ available: true });
    queryMocks.updateAnalysisReport.mockResolvedValue(undefined);
  });

  it("reuses a current completed result without any Ollama preflight", async () => {
    const cached = makeCompletedAiInsights({
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
    });
    const state = await getReportAiInsightsState(
      makeReportRow({ aiInsights: cached }),
      ANALYSIS_STATE,
    );

    expect(state).toEqual({ status: "completed", insights: cached });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
  });

  it("checks Ollama for a ready report and surfaces unavailable without generating", async () => {
    const ready = await getReportAiInsightsState(makeReportRow(), ANALYSIS_STATE);
    expect(ready).toMatchObject({ status: "available", provider: "ollama" });
    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledWith("llama3.2:3b");

    aiMocks.checkOllamaAvailability.mockResolvedValueOnce({
      available: false,
      code: "OLLAMA_MODEL_MISSING",
      message: "The configured Ollama model is not installed.",
    });
    const unavailable = await getReportAiInsightsState(makeReportRow(), ANALYSIS_STATE);
    expect(unavailable).toEqual({
      status: "unavailable",
      provider: "ollama",
      model: "llama3.2:3b",
      providerLabel: "Ollama (local)",
      message: "The configured Ollama model is not installed.",
    });
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });

  it("skips the local preflight for cloud providers and configuration states", async () => {
    aiMocks.resolveAiConfig.mockReturnValueOnce(configuredCloud());
    const cloud = await getReportAiInsightsState(makeReportRow(), ANALYSIS_STATE);
    expect(cloud).toMatchObject({ status: "available", provider: "google" });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();

    aiMocks.resolveAiConfig.mockReturnValueOnce({
      status: "not_configured",
      message: "Optional free local setup.",
    });
    const notConfigured = await getReportAiInsightsState(makeReportRow(), ANALYSIS_STATE);
    expect(notConfigured).toEqual({
      status: "not_configured",
      message: "Optional free local setup.",
    });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
  });

  it("returns not_available for incomplete deterministic analysis without calling Ollama", async () => {
    const state = await getReportAiInsightsState(makeReportRow({ result: null }), {
      status: "not_run",
    });

    expect(state).toMatchObject({ status: "not_available" });
    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
  });

  it("returns a failed state for a current stored failure after preflight passes", async () => {
    const failed = makeFailedAiInsights({
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
    });
    const state = await getReportAiInsightsState(
      makeReportRow({ aiInsights: failed }),
      ANALYSIS_STATE,
    );

    expect(state).toMatchObject({
      status: "failed",
      message: failed.error.message,
      canRetry: true,
    });
    expect(aiMocks.checkOllamaAvailability).toHaveBeenCalledTimes(1);
  });

  it("keeps stored completed insights visible without preflight when config is removed", async () => {
    const cached = makeCompletedAiInsights({
      analyzerVersion: ANALYZER_VERSION,
      provider: "ollama",
      model: "llama3.2:3b",
      promptVersion: AI_PROMPT_VERSION,
      explanations: makeModelOutput([firstFindingId()]).explanations,
    });

    for (const config of [
      { status: "not_configured", message: "Optional free local setup." },
      { status: "misconfigured", message: "Fix AI settings." },
    ] as const) {
      aiMocks.resolveAiConfig.mockReturnValueOnce(config);
      const state = await getReportAiInsightsState(
        makeReportRow({ aiInsights: cached }),
        ANALYSIS_STATE,
      );
      expect(state).toEqual({ status: "completed", insights: cached });
    }

    expect(aiMocks.checkOllamaAvailability).not.toHaveBeenCalled();
    expect(aiMocks.requestAiStructuredOutput).not.toHaveBeenCalled();
    expect(queryMocks.updateAnalysisReport).not.toHaveBeenCalled();
  });
});
