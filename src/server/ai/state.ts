import "server-only";

import type { AiConfigResolution } from "@/server/ai/config";
import { AI_PROMPT_VERSION } from "@/server/ai/prompt";
import {
  AI_PROVIDER_LABELS,
  type AiInsightsState,
  type AiProviderId,
  type CompletedAiInsights,
  type FailedAiInsights,
  type StoredAiInsights,
} from "@/types/ai-insights";
import type { ReportAnalysisState, CompletedDeterministicAnalysis } from "@/types/report-analysis";

export type ProviderAvailability =
  { status: "available" } | { status: "unavailable"; message: string };

export type AiInsightsIdentity = {
  analyzerVersion: string;
  promptVersion: string;
  provider: AiProviderId;
  model: string;
};

function identityForCompleted(insights: CompletedAiInsights): AiInsightsIdentity {
  return {
    analyzerVersion: insights.analyzerVersion,
    promptVersion: insights.promptVersion,
    provider: insights.provider,
    model: insights.model,
  };
}

function identityForFailed(insights: FailedAiInsights): AiInsightsIdentity {
  return {
    analyzerVersion: insights.analyzerVersion,
    promptVersion: insights.promptVersion,
    provider: insights.provider,
    model: insights.model,
  };
}

function identitiesMatch(left: AiInsightsIdentity, right: AiInsightsIdentity): boolean {
  return (
    left.analyzerVersion === right.analyzerVersion &&
    left.promptVersion === right.promptVersion &&
    left.provider === right.provider &&
    left.model === right.model
  );
}

function availableMessage(provider: AiProviderId, model: string): string {
  const providerLabel = AI_PROVIDER_LABELS[provider];
  if (provider === "ollama") {
    return `Ollama is ready with ${model}. Generate explanations for up to 10 deterministic findings. Only metadata and file paths are sent to the local model; source code is never sent.`;
  }
  return `${providerLabel} is ready with ${model}. Generate explanations for up to 10 deterministic findings. Only bounded finding metadata and file paths are sent; source code is never sent.`;
}

export function isCurrentAiInsights(
  stored: StoredAiInsights,
  result: CompletedDeterministicAnalysis,
  provider: AiProviderId,
  model: string,
): boolean {
  const current: AiInsightsIdentity = {
    analyzerVersion: result.analyzerVersion,
    promptVersion: AI_PROMPT_VERSION,
    provider,
    model,
  };

  if (stored.status === "completed") {
    return identitiesMatch(identityForCompleted(stored), current);
  }
  return identitiesMatch(identityForFailed(stored), current);
}

export function resolveAiInsightsState(input: {
  analysis: ReportAnalysisState;
  config: AiConfigResolution;
  stored: StoredAiInsights | null;
  providerAvailability: ProviderAvailability;
}): AiInsightsState {
  const { analysis, config, stored, providerAvailability } = input;

  if (analysis.status !== "completed") {
    return {
      status: "not_available",
      message: "Run deterministic analysis before generating AI explanations.",
    };
  }

  const result = analysis.result;
  if (result.findings.length === 0) {
    return {
      status: "no_findings",
      message:
        "Deterministic analysis found no matching findings to explain. AI explanations are not needed.",
    };
  }

  const storedCompleted = stored?.status === "completed" ? stored : null;

  if (config.status !== "configured") {
    if (
      storedCompleted &&
      storedCompleted.analyzerVersion === result.analyzerVersion &&
      storedCompleted.promptVersion === AI_PROMPT_VERSION
    ) {
      return { status: "completed", insights: storedCompleted };
    }

    if (storedCompleted) {
      return {
        status: "stale",
        insights: storedCompleted,
        canRegenerate: false,
        message:
          "These AI explanations were generated with a different analyzer version or prompt. Restore AI settings in .env.local and restart the app to regenerate them.",
      };
    }

    if (config.status === "not_configured") {
      return { status: "not_configured", message: config.message };
    }

    return { status: "misconfigured", message: config.message };
  }

  const { provider, model } = config.config;
  const providerLabel = AI_PROVIDER_LABELS[provider];
  const currentIdentity: AiInsightsIdentity = {
    analyzerVersion: result.analyzerVersion,
    promptVersion: AI_PROMPT_VERSION,
    provider,
    model,
  };

  if (
    stored?.status === "completed" &&
    identitiesMatch(identityForCompleted(stored), currentIdentity)
  ) {
    return { status: "completed", insights: stored };
  }

  if (providerAvailability.status === "unavailable") {
    return {
      status: "unavailable",
      provider,
      model,
      providerLabel,
      message: providerAvailability.message,
    };
  }

  if (stored?.status === "completed") {
    return {
      status: "stale",
      insights: stored,
      canRegenerate: true,
      message:
        "These AI explanations were generated with a different analyzer version, prompt, provider, or model. Regenerate them to match the current deterministic findings.",
    };
  }

  if (stored?.status === "failed" && identitiesMatch(identityForFailed(stored), currentIdentity)) {
    return {
      status: "failed",
      insights: stored,
      message: stored.error.message,
      canRetry: stored.error.retryable,
      providerLabel,
    };
  }

  return {
    status: "available",
    provider,
    model,
    providerLabel,
    message: availableMessage(provider, model),
  };
}
