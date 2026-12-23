import "server-only";

import { z } from "zod";

import type { ConfiguredAiProvider } from "@/server/ai/config";
import { OLLAMA_BASE_URL } from "@/server/ai/config";
import type { AiInsightsPrompt } from "@/server/ai/prompt";
import type { AiInsightsError, AiInsightsErrorCode } from "@/types/ai-insights";

export const AI_REQUEST_TIMEOUT_MS = 30_000;
export const OLLAMA_PREFLIGHT_TIMEOUT_MS = 2_000;
export const OLLAMA_PREFLIGHT_CACHE_TTL_MS = 15_000;

export class AiProviderRequestError extends Error {
  readonly code: AiInsightsErrorCode;
  readonly retryable: boolean;

  constructor(error: AiInsightsError) {
    super(error.message);
    this.name = "AiProviderRequestError";
    this.code = error.code;
    this.retryable = error.retryable;
  }

  toSafeError(): AiInsightsError {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
    };
  }
}

class RequestTimeoutError extends Error {
  constructor() {
    super("Request timed out");
    this.name = "RequestTimeoutError";
  }
}

const chatCompletionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string(),
        }),
      }),
    )
    .min(1),
});

const ollamaTagsResponseSchema = z.object({
  models: z.array(
    z.object({
      name: z.string().optional(),
      model: z.string().optional(),
    }),
  ),
});

export type OllamaAvailability =
  | { available: true }
  | {
      available: false;
      code: "OLLAMA_UNREACHABLE" | "OLLAMA_MODEL_MISSING" | "OLLAMA_PREFLIGHT_FAILED";
      message: string;
    };

type OllamaPreflightOptions = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  bypassCache?: boolean;
};

const ollamaPreflightCache = new Map<string, { expiresAt: number; result: OllamaAvailability }>();

export function clearOllamaAvailabilityCache(): void {
  ollamaPreflightCache.clear();
}

function isOllama(provider: ConfiguredAiProvider["provider"]): boolean {
  return provider === "ollama";
}

function invalidResponseError(): AiProviderRequestError {
  return new AiProviderRequestError({
    code: "AI_INVALID_RESPONSE",
    message: "The AI provider returned a response that could not be read. Try again.",
    retryable: true,
  });
}

function extractJsonFromContent(content: string): unknown {
  let text = content.trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(text);
  if (fenced?.[1]) {
    text = fenced[1].trim();
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalidResponseError();
  }
}

async function withRequestTimeout<T>(
  timeoutMs: number,
  action: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await action(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new RequestTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function mapProviderStatusError(
  provider: ConfiguredAiProvider["provider"],
  status: number,
): AiProviderRequestError {
  if (status === 401 || status === 403) {
    return new AiProviderRequestError({
      code: "AI_AUTH_FAILED",
      message:
        "The AI provider rejected the API key. Check AI_API_KEY in .env.local, or use Ollama locally without a key.",
      retryable: false,
    });
  }

  if (status === 429) {
    return new AiProviderRequestError({
      code: "AI_RATE_LIMITED",
      message:
        "The AI provider's free-tier rate limit was reached. Wait a little and try again, or use Ollama locally.",
      retryable: true,
    });
  }

  if (status === 404) {
    return new AiProviderRequestError({
      code: "AI_MODEL_UNAVAILABLE",
      message:
        "The configured AI model is not available at the provider. Check AI_MODEL and provider setup.",
      retryable: false,
    });
  }

  if (status === 400 || status === 422) {
    return new AiProviderRequestError({
      code: "AI_REQUEST_REJECTED",
      message: isOllama(provider)
        ? "The local AI model rejected the request. Try a smaller model or check AI_MODEL in .env.local."
        : "The AI provider rejected the request. Check AI_MODEL and provider settings in .env.local.",
      retryable: false,
    });
  }

  if (status >= 500) {
    return new AiProviderRequestError({
      code: "AI_PROVIDER_UNAVAILABLE",
      message: isOllama(provider)
        ? "The local AI model could not complete this request. It may be too large for available memory; try a smaller model or close other applications."
        : "The AI provider is temporarily unavailable. Try again later, or use Ollama locally.",
      retryable: true,
    });
  }

  return new AiProviderRequestError({
    code: "AI_PROVIDER_UNAVAILABLE",
    message:
      "The AI provider could not complete the request. Try again later, or use Ollama locally.",
    retryable: true,
  });
}

/**
 * Calls an OpenAI-compatible chat completions endpoint and returns parsed JSON.
 * Raw provider responses, headers, and API keys never appear in thrown errors.
 */
export async function requestAiStructuredOutput(
  config: ConfiguredAiProvider,
  prompt: AiInsightsPrompt,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  let payload: unknown;
  try {
    payload = await withRequestTimeout(AI_REQUEST_TIMEOUT_MS, async (signal) => {
      const response = await fetchImpl(config.chatCompletionsUrl, {
        method: "POST",
        headers,
        cache: "no-store",
        body: JSON.stringify({
          model: config.model,
          messages: [
            { role: "system", content: prompt.system },
            { role: "user", content: prompt.user },
          ],
          temperature: 0.2,
          stream: false,
          response_format: { type: "json_object" },
        }),
        signal,
      });

      if (!response.ok) {
        throw mapProviderStatusError(config.provider, response.status);
      }

      try {
        return (await response.json()) as unknown;
      } catch (error) {
        if (signal.aborted) {
          throw error;
        }
        throw invalidResponseError();
      }
    });
  } catch (error) {
    if (error instanceof RequestTimeoutError) {
      throw new AiProviderRequestError({
        code: "AI_TIMEOUT",
        message: isOllama(config.provider)
          ? "The local AI model did not finish in time. It may be too large for your laptop; try a smaller model or close other applications."
          : "The AI provider timed out. Try again later, or use Ollama locally.",
        retryable: true,
      });
    }

    if (error instanceof AiProviderRequestError) {
      throw error;
    }

    throw new AiProviderRequestError({
      code: "AI_PROVIDER_UNREACHABLE",
      message: isOllama(config.provider)
        ? "Ollama is not reachable at http://localhost:11434. Start Ollama locally and try again."
        : "The AI provider could not be reached. Check your connection and try again, or use Ollama locally.",
      retryable: true,
    });
  }

  const parsed = chatCompletionResponseSchema.safeParse(payload);
  const content = parsed.success ? parsed.data.choices[0]?.message.content : undefined;
  if (!content || content.trim().length === 0) {
    throw invalidResponseError();
  }

  return extractJsonFromContent(content);
}

function normalizeOllamaModelName(value: string): string {
  const normalized = value.trim().toLowerCase();
  return normalized.endsWith(":latest") ? normalized.slice(0, -":latest".length) : normalized;
}

function unreachableOllama(): OllamaAvailability {
  return {
    available: false,
    code: "OLLAMA_UNREACHABLE",
    message:
      "Ollama is not reachable at http://localhost:11434. Start Ollama on this computer and refresh this report. AI explanations are unavailable until then; deterministic analysis is unaffected.",
  };
}

/**
 * Lightweight local Ollama check used before showing or running generation.
 * Results (including failures) are cached briefly so page loads stay fast.
 */
export async function checkOllamaAvailability(
  model: string,
  options: OllamaPreflightOptions = {},
): Promise<OllamaAvailability> {
  const now = options.now ?? Date.now;
  const cacheKey = model.trim();
  const cached = ollamaPreflightCache.get(cacheKey);
  if (!options.bypassCache && cached && cached.expiresAt > now()) {
    return cached.result;
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let result: OllamaAvailability;

  let httpOk = false;
  let payload: unknown = null;
  try {
    httpOk = await withRequestTimeout(OLLAMA_PREFLIGHT_TIMEOUT_MS, async (signal) => {
      const response = await fetchImpl(`${OLLAMA_BASE_URL}/api/tags`, {
        method: "GET",
        cache: "no-store",
        signal,
      });

      if (!response.ok) {
        return false;
      }

      try {
        payload = (await response.json()) as unknown;
      } catch (error) {
        if (signal.aborted) {
          throw error;
        }
        payload = null;
      }

      return true;
    });
  } catch {
    result = unreachableOllama();
    ollamaPreflightCache.set(cacheKey, {
      expiresAt: now() + OLLAMA_PREFLIGHT_CACHE_TTL_MS,
      result,
    });
    return result;
  }

  if (!httpOk) {
    result = {
      available: false,
      code: "OLLAMA_PREFLIGHT_FAILED",
      message:
        "Ollama answered but its local model list could not be checked. Make sure Ollama is running, then refresh this report. AI explanations are unavailable until then; deterministic analysis is unaffected.",
    };
  } else {
    const parsed = ollamaTagsResponseSchema.safeParse(payload);
    if (!parsed.success) {
      result = {
        available: false,
        code: "OLLAMA_PREFLIGHT_FAILED",
        message:
          "Ollama answered but its local model list could not be checked. Make sure Ollama is running, then refresh this report. AI explanations are unavailable until then; deterministic analysis is unaffected.",
      };
    } else {
      const configured = normalizeOllamaModelName(model);
      const installed = parsed.data.models.flatMap((item) =>
        [item.name, item.model]
          .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
          .map(normalizeOllamaModelName),
      );

      result = installed.includes(configured)
        ? { available: true }
        : {
            available: false,
            code: "OLLAMA_MODEL_MISSING",
            message: `The configured Ollama model "${model.trim()}" is not installed. Run "ollama pull ${model.trim()}" or configure a smaller installed model, then refresh this report. AI explanations are unavailable until then; deterministic analysis is unaffected.`,
          };
    }
  }

  ollamaPreflightCache.set(cacheKey, {
    expiresAt: now() + OLLAMA_PREFLIGHT_CACHE_TTL_MS,
    result,
  });
  return result;
}
