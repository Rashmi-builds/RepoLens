import "server-only";

import { getEnv } from "@/env";
import { AI_PROVIDERS, AI_PROVIDER_LABELS, type AiProviderId } from "@/types/ai-insights";

export const OLLAMA_BASE_URL = "http://localhost:11434";

export const AI_CHAT_COMPLETIONS_URLS: Record<AiProviderId, string> = {
  ollama: `${OLLAMA_BASE_URL}/v1/chat/completions`,
  google: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
};

export const AI_PROVIDER_REQUIRES_API_KEY: Record<AiProviderId, boolean> = {
  ollama: false,
  google: true,
  openrouter: true,
  groq: true,
};

export const AI_PROVIDER_MAX_LENGTH = 32;
export const AI_MODEL_MAX_LENGTH = 200;

const OPENROUTER_FREE_MODEL_SUFFIX = ":free";

export type AiConfigSource = {
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  AI_API_KEY?: string;
};

export type ConfiguredAiProvider = {
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  chatCompletionsUrl: string;
  apiKey?: string;
};

export type AiConfigResolution =
  | { status: "not_configured"; message: string }
  | { status: "misconfigured"; message: string }
  | { status: "configured"; config: ConfiguredAiProvider };

const NOT_CONFIGURED_MESSAGE =
  "AI explanations are optional and not configured. To enable them for free, run Ollama locally, pull a small model, and set AI_PROVIDER=ollama and AI_MODEL in .env.local.";

const INCOMPLETE_MESSAGE =
  "AI configuration is incomplete. Set both AI_PROVIDER and AI_MODEL in .env.local, then restart the app. Use AI_PROVIDER=ollama for a free local setup.";

const UNSUPPORTED_PROVIDER_MESSAGE =
  "AI_PROVIDER is not supported. Use ollama (free local, recommended), or one of the optional free-tier providers: google, openrouter, groq. Paid providers are not enabled.";

const MODEL_TOO_LONG_MESSAGE = `AI_MODEL is too long. Use the provider's exact model ID (maximum ${AI_MODEL_MAX_LENGTH} characters).`;

const OPENROUTER_FREE_MODEL_MESSAGE =
  'OpenRouter model IDs must end in ":free". Set AI_MODEL to a free OpenRouter model ID, or use AI_PROVIDER=ollama for a free local setup.';

function normalizedValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function isAiProviderId(value: string): value is AiProviderId {
  return (AI_PROVIDERS as readonly string[]).includes(value);
}

function isOpenRouterFreeModel(model: string): boolean {
  return (
    model.endsWith(OPENROUTER_FREE_MODEL_SUFFIX) &&
    model.length > OPENROUTER_FREE_MODEL_SUFFIX.length
  );
}

function providerBaseUrl(provider: AiProviderId): string {
  return AI_CHAT_COMPLETIONS_URLS[provider].replace(/\/chat\/completions$/, "");
}

/**
 * Resolves optional AI settings without throwing. Invalid or old AI
 * configuration never breaks deterministic analysis or report pages.
 */
export function resolveAiConfig(source: AiConfigSource = getEnv()): AiConfigResolution {
  const rawProvider = normalizedValue(source.AI_PROVIDER);
  const model = normalizedValue(source.AI_MODEL);

  if (!rawProvider && !model) {
    return { status: "not_configured", message: NOT_CONFIGURED_MESSAGE };
  }

  if (!rawProvider || !model) {
    return { status: "misconfigured", message: INCOMPLETE_MESSAGE };
  }

  if (rawProvider.length > AI_PROVIDER_MAX_LENGTH) {
    return { status: "misconfigured", message: UNSUPPORTED_PROVIDER_MESSAGE };
  }

  const provider = rawProvider.toLowerCase();
  if (!isAiProviderId(provider)) {
    return { status: "misconfigured", message: UNSUPPORTED_PROVIDER_MESSAGE };
  }

  if (model.length > AI_MODEL_MAX_LENGTH) {
    return { status: "misconfigured", message: MODEL_TOO_LONG_MESSAGE };
  }

  if (provider === "openrouter" && !isOpenRouterFreeModel(model)) {
    return { status: "misconfigured", message: OPENROUTER_FREE_MODEL_MESSAGE };
  }

  const apiKey = normalizedValue(source.AI_API_KEY);
  const requiresApiKey = AI_PROVIDER_REQUIRES_API_KEY[provider];

  if (requiresApiKey && !apiKey) {
    return {
      status: "misconfigured",
      message: `${AI_PROVIDER_LABELS[provider]} requires AI_API_KEY. Use AI_PROVIDER=ollama for a free local setup that needs no API key or account.`,
    };
  }

  return {
    status: "configured",
    config: {
      provider,
      model,
      baseUrl: providerBaseUrl(provider),
      chatCompletionsUrl: AI_CHAT_COMPLETIONS_URLS[provider],
      // Ollama is local and does not need auth. Never forward an optional key
      // to the local endpoint.
      ...(requiresApiKey && apiKey ? { apiKey } : {}),
    },
  };
}
