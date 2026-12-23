import "server-only";

import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional());
const optionalPostgresUrl = z.preprocess(
  emptyToUndefined,
  z.url({ protocol: /^postgres(?:ql)?$/ }).optional(),
);
const optionalSecret = z.preprocess(emptyToUndefined, z.string().min(32).optional());
const optionalAiProvider = z.preprocess(emptyToUndefined, z.string().min(1).optional());

const envSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.preprocess(emptyToUndefined, z.url().default("http://localhost:3000")),
  DATABASE_URL: optionalPostgresUrl,
  DATABASE_URL_UNPOOLED: optionalPostgresUrl,
  GITHUB_TOKEN: optionalString,
  // Kept as a tolerant string so an unknown or legacy AI_PROVIDER value never
  // breaks deterministic analysis or report pages. Provider validation lives
  // in src/server/ai/config.ts.
  AI_PROVIDER: optionalAiProvider,
  AI_MODEL: optionalString,
  AI_API_KEY: optionalString,
  SESSION_SECRET: optionalSecret,
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalString,
});

export type Env = z.infer<typeof envSchema>;

export class MissingEnvironmentError extends Error {
  readonly variable: string;

  constructor(variable: string) {
    super(`Missing required environment variable: ${variable}`);
    this.name = "MissingEnvironmentError";
    this.variable = variable;
  }
}

export class InvalidEnvironmentError extends Error {
  readonly fields: string[];

  constructor(fields: string[]) {
    const fieldList = fields.length > 0 ? fields.join(", ") : "environment";
    super(
      `Invalid environment configuration for: ${fieldList}. Check .env.local (values are hidden).`,
    );
    this.name = "InvalidEnvironmentError";
    this.fields = fields;
  }
}

let cachedEnv: Env | undefined;

function loadEnv(): Env {
  if (cachedEnv) return cachedEnv;

  const parsedEnv = envSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
    GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    AI_API_KEY: process.env.AI_API_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  });

  if (!parsedEnv.success) {
    const invalidFields = Array.from(
      new Set(parsedEnv.error.issues.map((issue) => issue.path.join(".") || "environment")),
    );

    // Do not include received values: they may contain credentials.
    throw new InvalidEnvironmentError(invalidFields);
  }

  cachedEnv = parsedEnv.data;
  return cachedEnv;
}

export function getEnv(): Env {
  return loadEnv();
}

export function requireDatabaseUrl(): string {
  const databaseUrl = getEnv().DATABASE_URL;
  if (!databaseUrl) {
    throw new MissingEnvironmentError("DATABASE_URL");
  }
  return databaseUrl;
}

export function requireSessionSecret(): string {
  const sessionSecret = getEnv().SESSION_SECRET;
  if (!sessionSecret) {
    throw new MissingEnvironmentError("SESSION_SECRET");
  }
  return sessionSecret;
}

export function getGitHubToken(): string | undefined {
  return getEnv().GITHUB_TOKEN;
}
