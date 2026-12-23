export const AI_INSIGHTS_SCHEMA_VERSION = 1 as const;

export const AI_PROVIDERS = ["ollama", "google", "openrouter", "groq"] as const;

export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  ollama: "Ollama (local)",
  google: "Google AI Studio",
  openrouter: "OpenRouter",
  groq: "Groq",
};

export const AI_MAX_CONTEXT_FINDINGS = 10;
export const AI_MAX_EXPLANATIONS = 10;

export const AI_INSIGHTS_ERROR_CODES = [
  "AI_AUTH_FAILED",
  "AI_RATE_LIMITED",
  "AI_TIMEOUT",
  "AI_PROVIDER_UNAVAILABLE",
  "AI_PROVIDER_UNREACHABLE",
  "AI_MODEL_UNAVAILABLE",
  "AI_REQUEST_REJECTED",
  "AI_INVALID_RESPONSE",
  "AI_OUTPUT_INVALID",
  "AI_UNEXPECTED_ERROR",
] as const;

export type AiInsightsErrorCode = (typeof AI_INSIGHTS_ERROR_CODES)[number];

export type AiInsightsError = {
  code: AiInsightsErrorCode;
  message: string;
  retryable: boolean;
};

export type AiFindingExplanation = {
  findingId: string;
  explanation: string;
  whyItMatters: string;
  suggestedAction: string;
};

export type ModelAiInsightsOutput = {
  summary: string;
  explanations: AiFindingExplanation[];
  limitations: string[];
};

export type CompletedAiInsights = {
  status: "completed";
  schemaVersion: typeof AI_INSIGHTS_SCHEMA_VERSION;
  analyzerVersion: string;
  provider: AiProviderId;
  model: string;
  promptVersion: string;
  generatedAt: string;
  summary: string;
  explanations: AiFindingExplanation[];
  limitations: string[];
};

export type FailedAiInsights = {
  status: "failed";
  schemaVersion: typeof AI_INSIGHTS_SCHEMA_VERSION;
  analyzerVersion: string;
  provider: AiProviderId;
  model: string;
  promptVersion: string;
  failedAt: string;
  error: AiInsightsError;
};

export type StoredAiInsights = CompletedAiInsights | FailedAiInsights;

export type AiInsightsState =
  | {
      status: "not_available";
      message: string;
    }
  | {
      status: "not_configured";
      message: string;
    }
  | {
      status: "misconfigured";
      message: string;
    }
  | {
      status: "no_findings";
      message: string;
    }
  | {
      status: "unavailable";
      provider: AiProviderId;
      model: string;
      providerLabel: string;
      message: string;
    }
  | {
      status: "available";
      provider: AiProviderId;
      model: string;
      providerLabel: string;
      message: string;
    }
  | {
      status: "completed";
      insights: CompletedAiInsights;
    }
  | {
      status: "stale";
      insights: CompletedAiInsights;
      message: string;
      canRegenerate: boolean;
    }
  | {
      status: "failed";
      insights: FailedAiInsights;
      message: string;
      canRetry: boolean;
      providerLabel: string;
    };
