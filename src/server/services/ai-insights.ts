import "server-only";

import {
  AI_PROVIDER_LABELS,
  type AiInsightsError,
  type AiInsightsState,
  type CompletedAiInsights,
  type FailedAiInsights,
} from "@/types/ai-insights";
import {
  buildAiInsightsContext,
  buildAiInsightsPrompt,
  AI_PROMPT_VERSION,
  AiProviderRequestError,
  checkOllamaAvailability,
  isCurrentAiInsights,
  parseStoredAiInsights,
  requestAiStructuredOutput,
  resolveAiConfig,
  resolveAiInsightsState,
  validateAiInsightsOutput,
  type ProviderAvailability,
} from "@/server/ai";
import { getAnalysisReportDetailForSession, updateAnalysisReport } from "@/server/db/queries";
import type { AnalysisReportDetailRow } from "@/server/db/queries";
import { logServerError, toAppError } from "@/server/http/errors";
import { toReportAnalysisState } from "@/server/services/report-analysis";
import type { CompletedDeterministicAnalysis, ReportAnalysisState } from "@/types/report-analysis";

const inFlightAiGenerations = new Map<string, Promise<AiInsightsState | null>>();

const OUTPUT_INVALID_MESSAGE =
  "The AI response could not be verified against the deterministic findings, so it was not saved. Try again.";

function createFailedAiInsights(
  result: CompletedDeterministicAnalysis,
  provider: CompletedAiInsights["provider"],
  model: string,
  error: AiInsightsError,
): FailedAiInsights {
  return {
    status: "failed",
    schemaVersion: 1,
    analyzerVersion: result.analyzerVersion,
    provider,
    model,
    promptVersion: AI_PROMPT_VERSION,
    failedAt: new Date().toISOString(),
    error,
  };
}

function toFailedState(
  failed: FailedAiInsights,
  providerLabel: string,
): Extract<AiInsightsState, { status: "failed" }> {
  return {
    status: "failed",
    insights: failed,
    message: failed.error.message,
    canRetry: failed.error.retryable,
    providerLabel,
  };
}

function toSafeProviderError(error: unknown): AiInsightsError {
  if (error instanceof AiProviderRequestError) {
    return error.toSafeError();
  }

  return {
    code: "AI_UNEXPECTED_ERROR",
    message:
      "AI explanations could not be generated because of an unexpected error. Deterministic analysis and scoring are unchanged. Try again later.",
    retryable: true,
  };
}

/**
 * Resolves the read-only AI explanation state for a report page, including a
 * brief cached Ollama availability check when generation could be offered.
 */
export async function getReportAiInsightsState(
  report: AnalysisReportDetailRow,
  analysis: ReportAnalysisState,
): Promise<AiInsightsState> {
  const stored = parseStoredAiInsights(report.aiInsights);
  const configResolution = resolveAiConfig();
  let providerAvailability: ProviderAvailability = { status: "available" };

  if (
    analysis.status === "completed" &&
    analysis.result.findings.length > 0 &&
    configResolution.status === "configured" &&
    configResolution.config.provider === "ollama"
  ) {
    const config = configResolution.config;
    const hasCurrentCompleted =
      stored?.status === "completed" &&
      isCurrentAiInsights(stored, analysis.result, config.provider, config.model);

    if (!hasCurrentCompleted) {
      const preflight = await checkOllamaAvailability(config.model);
      providerAvailability = preflight.available
        ? { status: "available" }
        : { status: "unavailable", message: preflight.message };
    }
  }

  return resolveAiInsightsState({
    analysis,
    config: configResolution,
    stored,
    providerAvailability,
  });
}

async function runGenerateAiInsightsForReport(
  reportId: string,
  sessionId: string,
): Promise<AiInsightsState | null> {
  const report = await getAnalysisReportDetailForSession(reportId, sessionId);
  if (!report || report.status !== "completed") return null;

  const analysis = toReportAnalysisState(report.result);
  if (analysis.status !== "completed") return null;

  const result = analysis.result;
  const stored = parseStoredAiInsights(report.aiInsights);
  const configResolution = resolveAiConfig();

  if (result.findings.length === 0) {
    return resolveAiInsightsState({
      analysis,
      config: configResolution,
      stored,
      providerAvailability: { status: "available" },
    });
  }

  if (configResolution.status !== "configured") {
    return resolveAiInsightsState({
      analysis,
      config: configResolution,
      stored,
      providerAvailability: { status: "available" },
    });
  }

  const config = configResolution.config;

  if (
    stored?.status === "completed" &&
    isCurrentAiInsights(stored, result, config.provider, config.model)
  ) {
    return { status: "completed", insights: stored };
  }

  if (config.provider === "ollama") {
    const preflight = await checkOllamaAvailability(config.model);
    if (!preflight.available) {
      return resolveAiInsightsState({
        analysis,
        config: configResolution,
        stored,
        providerAvailability: { status: "unavailable", message: preflight.message },
      });
    }
  }

  const context = buildAiInsightsContext(
    result,
    `${report.repositoryOwner}/${report.repositoryName}`,
  );
  const prompt = buildAiInsightsPrompt(context);
  const allowedFindingIds = new Set(context.analysis.findings.map((finding) => finding.findingId));

  let validated: {
    summary: string;
    explanations: CompletedAiInsights["explanations"];
    limitations: string[];
  };
  try {
    const rawOutput = await requestAiStructuredOutput(config, prompt);
    const validation = validateAiInsightsOutput(rawOutput, allowedFindingIds);
    if (!validation.ok) {
      throw new AiProviderRequestError({
        code: "AI_OUTPUT_INVALID",
        message: OUTPUT_INVALID_MESSAGE,
        retryable: true,
      });
    }
    validated = validation.data;
  } catch (error) {
    const safeError = toSafeProviderError(error);
    const appError = toAppError(error);
    logServerError("ai-insights", error, appError);

    const failed = createFailedAiInsights(result, config.provider, config.model, safeError);
    await updateAnalysisReport(report.id, { aiInsights: failed });
    return toFailedState(failed, AI_PROVIDER_LABELS[config.provider]);
  }

  const completed: CompletedAiInsights = {
    status: "completed",
    schemaVersion: 1,
    analyzerVersion: result.analyzerVersion,
    provider: config.provider,
    model: config.model,
    promptVersion: AI_PROMPT_VERSION,
    generatedAt: new Date().toISOString(),
    summary: validated.summary,
    explanations: validated.explanations,
    limitations: validated.limitations,
  };

  await updateAnalysisReport(report.id, {
    aiInsights: completed,
    aiModel: config.model,
    promptVersion: AI_PROMPT_VERSION,
  });

  return { status: "completed", insights: completed };
}

/**
 * Session-scoped manual AI explanation generation. Deduplicates concurrent
 * requests in this server process and never touches the deterministic result.
 */
export function generateAiInsightsForReport(
  reportId: string,
  sessionId: string,
): Promise<AiInsightsState | null> {
  const key = `${reportId}:${sessionId}`;
  const existing = inFlightAiGenerations.get(key);
  if (existing) return existing;

  const promise = runGenerateAiInsightsForReport(reportId, sessionId).finally(() => {
    if (inFlightAiGenerations.get(key) === promise) {
      inFlightAiGenerations.delete(key);
    }
  });
  inFlightAiGenerations.set(key, promise);
  return promise;
}
