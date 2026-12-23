import { describe, expect, it } from "vitest";

import { resolveAiConfig } from "@/server/ai/config";

describe("resolveAiConfig", () => {
  it("reports not_configured when provider and model are blank", () => {
    const result = resolveAiConfig({});
    expect(result.status).toBe("not_configured");
    if (result.status === "not_configured") {
      expect(result.message).toMatch(/ollama/i);
      expect(result.message).toMatch(/optional/i);
    }
  });

  it("reports misconfigured when only one of provider/model is set", () => {
    expect(resolveAiConfig({ AI_PROVIDER: "ollama" }).status).toBe("misconfigured");
    expect(resolveAiConfig({ AI_MODEL: "llama3.2:3b" }).status).toBe("misconfigured");
  });

  it("rejects unsupported and old paid provider names without echoing their values", () => {
    for (const provider of ["openai", "anthropic", "gateway", "unknown-secret-value"]) {
      const result = resolveAiConfig({
        AI_PROVIDER: provider,
        AI_MODEL: "some-model",
        AI_API_KEY: "SECRET_KEY_SHOULD_NOT_APPEAR",
      });
      expect(result.status).toBe("misconfigured");
      if (result.status === "misconfigured") {
        expect(result.message).not.toContain(provider);
        expect(result.message).not.toContain("SECRET_KEY_SHOULD_NOT_APPEAR");
        expect(result.message).toMatch(/ollama/i);
      }
    }
  });

  it("configures free local Ollama without an API key and ignores a stray key", () => {
    const result = resolveAiConfig({
      AI_PROVIDER: " OLLAMA ",
      AI_MODEL: " llama3.2:3b ",
      AI_API_KEY: "stray-key",
    });

    expect(result.status).toBe("configured");
    if (result.status === "configured") {
      expect(result.config).toMatchObject({
        provider: "ollama",
        model: "llama3.2:3b",
        chatCompletionsUrl: "http://localhost:11434/v1/chat/completions",
      });
      expect(result.config).not.toHaveProperty("apiKey");
    }
  });

  it("requires an API key for optional cloud providers and uses their fixed endpoints", () => {
    const expected = {
      google: {
        url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        model: "gemini-2.0-flash",
      },
      openrouter: {
        url: "https://openrouter.ai/api/v1/chat/completions",
        model: "meta-llama/llama-3.2-3b-instruct:free",
      },
      groq: {
        url: "https://api.groq.com/openai/v1/chat/completions",
        model: "llama-3.3-70b-versatile",
      },
    } as const;

    for (const [provider, { url, model }] of Object.entries(expected)) {
      const missingKey = resolveAiConfig({ AI_PROVIDER: provider, AI_MODEL: model });
      expect(missingKey.status).toBe("misconfigured");
      if (missingKey.status === "misconfigured") {
        expect(missingKey.message).toMatch(/AI_API_KEY/);
        expect(missingKey.message).not.toContain(model);
      }

      const configured = resolveAiConfig({
        AI_PROVIDER: provider,
        AI_MODEL: model,
        AI_API_KEY: "test-key-not-real",
      });
      expect(configured.status).toBe("configured");
      if (configured.status === "configured") {
        expect(configured.config.provider).toBe(provider);
        expect(configured.config.model).toBe(model);
        expect(configured.config.chatCompletionsUrl).toBe(url);
        expect(configured.config.apiKey).toBe("test-key-not-real");
      }
    }
  });

  it("requires OpenRouter model IDs to end with :free without echoing values", () => {
    for (const model of ["openai/gpt-4o", "some/model:paid", "some/model:FREE", ":free"]) {
      const result = resolveAiConfig({
        AI_PROVIDER: "openrouter",
        AI_MODEL: model,
        AI_API_KEY: "SECRET_KEY_SHOULD_NOT_APPEAR",
      });

      expect(result.status).toBe("misconfigured");
      if (result.status === "misconfigured") {
        expect(result.message).toMatch(/:free/);
        expect(result.message).not.toContain("SECRET_KEY_SHOULD_NOT_APPEAR");
        if (model !== ":free") {
          expect(result.message).not.toContain(model);
        }
      }
    }

    const trimmed = resolveAiConfig({
      AI_PROVIDER: "openrouter",
      AI_MODEL: "  meta-llama/llama-3.2-3b-instruct:free  ",
      AI_API_KEY: "test-key-not-real",
    });
    expect(trimmed.status).toBe("configured");
    if (trimmed.status === "configured") {
      expect(trimmed.config.provider).toBe("openrouter");
      expect(trimmed.config.model).toBe("meta-llama/llama-3.2-3b-instruct:free");
    }
  });

  it("enforces maximum provider and model configuration lengths without echoing values", () => {
    const longProvider = "x".repeat(33);
    const longProviderResult = resolveAiConfig({
      AI_PROVIDER: longProvider,
      AI_MODEL: "llama3.2:3b",
    });
    expect(longProviderResult.status).toBe("misconfigured");
    if (longProviderResult.status === "misconfigured") {
      expect(longProviderResult.message).toMatch(/ollama/i);
      expect(longProviderResult.message).not.toContain(longProvider);
    }

    const longModel = `MODEL_OVERFLOW_${"x".repeat(200)}`;
    const longModelResult = resolveAiConfig({
      AI_PROVIDER: "ollama",
      AI_MODEL: longModel,
    });
    expect(longModelResult.status).toBe("misconfigured");
    if (longModelResult.status === "misconfigured") {
      expect(longModelResult.message).toMatch(/200/);
      expect(longModelResult.message).not.toContain(longModel);
    }

    const boundaryModel = "m".repeat(200);
    const boundary = resolveAiConfig({ AI_PROVIDER: "ollama", AI_MODEL: boundaryModel });
    expect(boundary.status).toBe("configured");
    if (boundary.status === "configured") {
      expect(boundary.config.model).toBe(boundaryModel);
    }
  });
});
