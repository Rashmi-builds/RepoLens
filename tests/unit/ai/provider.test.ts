import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ConfiguredAiProvider } from "@/server/ai/config";
import { AI_CHAT_COMPLETIONS_URLS, OLLAMA_BASE_URL } from "@/server/ai/config";
import {
  AI_REQUEST_TIMEOUT_MS,
  AiProviderRequestError,
  OLLAMA_PREFLIGHT_CACHE_TTL_MS,
  OLLAMA_PREFLIGHT_TIMEOUT_MS,
  checkOllamaAvailability,
  clearOllamaAvailabilityCache,
  requestAiStructuredOutput,
} from "@/server/ai/provider";
import type { AiInsightsPrompt } from "@/server/ai/prompt";

const PROMPT: AiInsightsPrompt = { system: "System policy", user: "User data" };

function ollamaConfig(overrides: Partial<ConfiguredAiProvider> = {}): ConfiguredAiProvider {
  return {
    provider: "ollama",
    model: "llama3.2:3b",
    baseUrl: OLLAMA_BASE_URL,
    chatCompletionsUrl: AI_CHAT_COMPLETIONS_URLS.ollama,
    ...overrides,
  };
}

function cloudConfig(provider: "google" | "openrouter" | "groq" = "google"): ConfiguredAiProvider {
  return {
    provider,
    model: "free-model",
    baseUrl: AI_CHAT_COMPLETIONS_URLS[provider].replace(/\/chat\/completions$/, ""),
    chatCompletionsUrl: AI_CHAT_COMPLETIONS_URLS[provider],
    apiKey: "SECRET_TEST_API_KEY",
  };
}

function chatResponse(content: string, status = 200): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function catchError(promise: Promise<unknown>): Promise<AiProviderRequestError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AiProviderRequestError);
    return error as AiProviderRequestError;
  }
  throw new Error("Expected request to fail.");
}

describe("requestAiStructuredOutput", () => {
  beforeEach(() => {
    clearOllamaAvailabilityCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends an OpenAI-compatible JSON-mode request to the configured cloud endpoint", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(chatResponse('{"summary":"ok"}'));
    const config = cloudConfig("google");

    const result = await requestAiStructuredOutput(config, PROMPT, { fetchImpl });

    expect(result).toEqual({ summary: "ok" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(AI_CHAT_COMPLETIONS_URLS.google);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer SECRET_TEST_API_KEY",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      model: "free-model",
      messages: [
        { role: "system", content: "System policy" },
        { role: "user", content: "User data" },
      ],
      temperature: 0.2,
      stream: false,
      response_format: { type: "json_object" },
    });
  });

  it("does not send an Authorization header to local Ollama", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(chatResponse('{"summary":"local"}'));

    await requestAiStructuredOutput(ollamaConfig(), PROMPT, { fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("extracts JSON from a fenced code block when the model wraps its answer", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(chatResponse('```json\n{"summary":"fenced"}\n```'));

    await expect(requestAiStructuredOutput(ollamaConfig(), PROMPT, { fetchImpl })).resolves.toEqual(
      { summary: "fenced" },
    );
  });

  it.each([
    [401, "AI_AUTH_FAILED", false],
    [403, "AI_AUTH_FAILED", false],
    [429, "AI_RATE_LIMITED", true],
    [404, "AI_MODEL_UNAVAILABLE", false],
    [400, "AI_REQUEST_REJECTED", false],
    [422, "AI_REQUEST_REJECTED", false],
    [500, "AI_PROVIDER_UNAVAILABLE", true],
  ] as const)(
    "maps HTTP %s to %s without exposing provider bodies or API keys",
    async (status, code, retryable) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(new Response("RAW_PROVIDER_BODY_SECRET", { status }));
      const error = await catchError(
        requestAiStructuredOutput(cloudConfig(), PROMPT, { fetchImpl }),
      );

      expect(error.code).toBe(code);
      expect(error.retryable).toBe(retryable);
      expect(error.message).not.toContain("RAW_PROVIDER_BODY_SECRET");
      expect(error.message).not.toContain("SECRET_TEST_API_KEY");
      expect(JSON.stringify(error.toSafeError())).not.toContain("SECRET_TEST_API_KEY");
    },
  );

  it("gives memory/model guidance for local Ollama 500 responses and timeouts", async () => {
    const serverError = await catchError(
      requestAiStructuredOutput(ollamaConfig(), PROMPT, {
        fetchImpl: vi.fn().mockResolvedValue(new Response("out of memory", { status: 500 })),
      }),
    );
    expect(serverError.code).toBe("AI_PROVIDER_UNAVAILABLE");
    expect(serverError.message).toMatch(/too large for available memory|smaller model/i);

    vi.useFakeTimers();
    const hangingFetch = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    const pending = requestAiStructuredOutput(ollamaConfig(), PROMPT, {
      fetchImpl: hangingFetch as unknown as typeof fetch,
    });
    const assertion = expect(pending).rejects.toMatchObject({
      code: "AI_TIMEOUT",
      retryable: true,
    });
    await vi.advanceTimersByTimeAsync(AI_REQUEST_TIMEOUT_MS);
    await assertion;
  });

  it("keeps the timeout active until the response body is fully read", async () => {
    vi.useFakeTimers();
    let markBodyStarted: (() => void) | undefined;
    const bodyStarted = new Promise<void>((resolve) => {
      markBodyStarted = resolve;
    });
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => {
          markBodyStarted?.();
          return new Promise<unknown>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal?.aborted) {
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        },
      } as Response);
    });

    const pending = requestAiStructuredOutput(ollamaConfig(), PROMPT, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const assertion = expect(pending).rejects.toMatchObject({
      code: "AI_TIMEOUT",
      retryable: true,
    });

    await bodyStarted;
    await vi.advanceTimersByTimeAsync(AI_REQUEST_TIMEOUT_MS);
    await assertion;
  });

  it("maps network failures safely without leaking the underlying error message", async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValue(new TypeError("connect failed at secret-internal-host"));

    const localError = await catchError(
      requestAiStructuredOutput(ollamaConfig(), PROMPT, { fetchImpl }),
    );
    expect(localError.code).toBe("AI_PROVIDER_UNREACHABLE");
    expect(localError.retryable).toBe(true);
    expect(localError.message).toMatch(/Ollama is not reachable/i);
    expect(localError.message).not.toContain("secret-internal-host");

    const cloudError = await catchError(
      requestAiStructuredOutput(cloudConfig("groq"), PROMPT, { fetchImpl }),
    );
    expect(cloudError.code).toBe("AI_PROVIDER_UNREACHABLE");
    expect(cloudError.message).toMatch(/could not be reached/i);
    expect(cloudError.message).not.toContain("secret-internal-host");
  });

  it("rejects unreadable, empty, or non-JSON model content as AI_INVALID_RESPONSE", async () => {
    const responses = [
      new Response("not json", { status: 200 }),
      new Response(JSON.stringify({ choices: [] }), { status: 200 }),
      new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }),
      chatResponse("TOP_SECRET_CONTENT is not valid json"),
    ];

    for (const response of responses) {
      const error = await catchError(
        requestAiStructuredOutput(ollamaConfig(), PROMPT, {
          fetchImpl: vi.fn().mockResolvedValue(response),
        }),
      );
      expect(error.code).toBe("AI_INVALID_RESPONSE");
      expect(error.retryable).toBe(true);
      expect(error.message).not.toContain("TOP_SECRET_CONTENT");
    }
  });
});

describe("checkOllamaAvailability", () => {
  beforeEach(() => {
    clearOllamaAvailabilityCache();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function tagsResponse(names: string[]): Response {
    return new Response(JSON.stringify({ models: names.map((name) => ({ name, model: name })) }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  it("checks the local tags endpoint and matches :latest normalization both ways", async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => tagsResponse(["llama3.2:latest", "qwen2.5:1.5b"]));

    const bare = await checkOllamaAvailability("llama3.2", { fetchImpl });
    expect(bare).toEqual({ available: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      `${OLLAMA_BASE_URL}/api/tags`,
      expect.objectContaining({ method: "GET", cache: "no-store" }),
    );
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toBeUndefined();

    const explicitLatest = await checkOllamaAvailability("llama3.2:latest", { fetchImpl });
    expect(explicitLatest).toEqual({ available: true });

    const installedBare = await checkOllamaAvailability("qwen2.5:1.5b:latest", {
      fetchImpl: vi.fn().mockResolvedValue(tagsResponse(["qwen2.5:1.5b"])),
    });
    expect(installedBare).toEqual({ available: true });
  });

  it("reports a missing installed model with a safe install hint", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(tagsResponse(["other-model:latest"]));

    const result = await checkOllamaAvailability("llama3.2:3b", { fetchImpl });

    expect(result.available).toBe(false);
    if (!result.available) {
      expect(result.code).toBe("OLLAMA_MODEL_MISSING");
      expect(result.message).toMatch(/ollama pull llama3\.2:3b/);
      expect(result.message).toMatch(/deterministic analysis is unaffected/i);
    }
  });

  it("reports unreachable Ollama, preflight HTTP failures, and malformed tags safely", async () => {
    const unreachable = await checkOllamaAvailability("llama3.2:3b", {
      fetchImpl: vi.fn().mockRejectedValue(new TypeError("connect failed")),
    });
    expect(unreachable.available).toBe(false);
    if (!unreachable.available) {
      expect(unreachable.code).toBe("OLLAMA_UNREACHABLE");
      expect(unreachable.message).toMatch(/localhost:11434/);
      expect(unreachable.message).not.toContain("connect failed");
    }

    clearOllamaAvailabilityCache();
    const httpFailure = await checkOllamaAvailability("llama3.2:3b", {
      fetchImpl: vi.fn().mockResolvedValue(new Response("RAW_BODY", { status: 500 })),
    });
    expect(httpFailure.available).toBe(false);
    if (!httpFailure.available) {
      expect(httpFailure.code).toBe("OLLAMA_PREFLIGHT_FAILED");
      expect(httpFailure.message).not.toContain("RAW_BODY");
    }

    clearOllamaAvailabilityCache();
    const malformed = await checkOllamaAvailability("llama3.2:3b", {
      fetchImpl: vi.fn().mockResolvedValue(new Response("not json", { status: 200 })),
    });
    expect(malformed.available).toBe(false);
    if (!malformed.available) {
      expect(malformed.code).toBe("OLLAMA_PREFLIGHT_FAILED");
    }
  });

  it("caches preflight results briefly and refetches after the TTL", async () => {
    let now = 1_000;
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => tagsResponse(["llama3.2:3b", "qwen2.5:1.5b"]));

    const first = await checkOllamaAvailability("llama3.2:3b", { fetchImpl, now: () => now });
    expect(first.available).toBe(true);
    const second = await checkOllamaAvailability("llama3.2:3b", {
      fetchImpl,
      now: () => now + OLLAMA_PREFLIGHT_CACHE_TTL_MS - 1,
    });
    expect(second.available).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    now += OLLAMA_PREFLIGHT_CACHE_TTL_MS;
    const third = await checkOllamaAvailability("llama3.2:3b", { fetchImpl, now: () => now });
    expect(third.available).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    const differentModel = await checkOllamaAvailability("qwen2.5:1.5b", {
      fetchImpl,
      now: () => now,
    });
    expect(differentModel.available).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("uses a short timeout for the local preflight", async () => {
    vi.useFakeTimers();
    const hangingFetch = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const pending = checkOllamaAvailability("llama3.2:3b", {
      fetchImpl: hangingFetch as unknown as typeof fetch,
    });
    let settled: Awaited<typeof pending> | undefined;
    void pending.then((result) => {
      settled = result;
    });
    await vi.advanceTimersByTimeAsync(OLLAMA_PREFLIGHT_TIMEOUT_MS);
    await Promise.resolve();
    expect(settled?.available).toBe(false);
    if (settled && !settled.available) {
      expect(settled.code).toBe("OLLAMA_UNREACHABLE");
    }
  });

  it("keeps the preflight timeout active while reading the tags body", async () => {
    vi.useFakeTimers();
    let markBodyStarted: (() => void) | undefined;
    const bodyStarted = new Promise<void>((resolve) => {
      markBodyStarted = resolve;
    });
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => {
          markBodyStarted?.();
          return new Promise<unknown>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal?.aborted) {
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        },
      } as Response);
    });

    const pending = checkOllamaAvailability("llama3.2:3b", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await bodyStarted;
    await vi.advanceTimersByTimeAsync(OLLAMA_PREFLIGHT_TIMEOUT_MS);
    const result = await pending;

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.available).toBe(false);
    if (!result.available) {
      expect(result.code).toBe("OLLAMA_UNREACHABLE");
    }
  });
});
