export const E2E_APP_PORT = 3100;
export const E2E_FAKE_GITHUB_PORT = 4010;
export const E2E_APP_URL = `http://127.0.0.1:${E2E_APP_PORT}`;
export const E2E_FAKE_GITHUB_URL = `http://127.0.0.1:${E2E_FAKE_GITHUB_PORT}`;

export const E2E_REPOSITORY_OWNER = "repolens-e2e";
export const E2E_REPOSITORY_NAME = "sample-app";
export const E2E_REPOSITORY_URL = `https://github.com/${E2E_REPOSITORY_OWNER}/${E2E_REPOSITORY_NAME}`;
export const E2E_REPOSITORY_FULL_NAME = `${E2E_REPOSITORY_OWNER}/${E2E_REPOSITORY_NAME}`;

// Deliberately fixed, non-secret test values. They override any shell values
// and block Next.js from filling these keys from .env.local during E2E.
export const E2E_SESSION_SECRET = "repolens-e2e-session-secret-0123456789abcdef";
export const E2E_SESSION_COOKIE_NAME = "repolens_session";

const DEFAULT_E2E_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/repolens_e2e";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function resolveE2EDatabaseUrl(): string {
  const rawValue = process.env.E2E_DATABASE_URL?.trim() || DEFAULT_E2E_DATABASE_URL;

  let url: URL;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error("E2E_DATABASE_URL must be a valid local PostgreSQL connection URL.");
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("E2E_DATABASE_URL must use the postgres or postgresql protocol.");
  }

  if (!LOOPBACK_HOSTNAMES.has(url.hostname.toLowerCase())) {
    throw new Error(
      "E2E_DATABASE_URL must point to a loopback PostgreSQL host (localhost, 127.0.0.1, or ::1).",
    );
  }

  const databaseName = url.pathname.replace(/^\//, "");
  if (!databaseName || !/e2e/i.test(databaseName)) {
    throw new Error(
      "E2E_DATABASE_URL must target a dedicated test database whose name contains 'e2e'.",
    );
  }

  return url.toString();
}

export const E2E_DATABASE_URL = resolveE2EDatabaseUrl();

export function buildE2EAppEnv(): Record<string, string> {
  return {
    E2E_TEST_MODE: "1",
    E2E_APP_PORT: String(E2E_APP_PORT),
    E2E_FAKE_GITHUB_PORT: String(E2E_FAKE_GITHUB_PORT),
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_ENV: "production",
    PORT: String(E2E_APP_PORT),
    NEXT_PUBLIC_APP_URL: E2E_APP_URL,
    DATABASE_URL: E2E_DATABASE_URL,
    DATABASE_URL_UNPOOLED: E2E_DATABASE_URL,
    GITHUB_TOKEN: "",
    GITHUB_API_BASE_URL: E2E_FAKE_GITHUB_URL,
    SESSION_SECRET: E2E_SESSION_SECRET,
    AI_PROVIDER: "",
    AI_MODEL: "",
    AI_API_KEY: "",
    VERCEL: "",
    RENDER: "",
  };
}
