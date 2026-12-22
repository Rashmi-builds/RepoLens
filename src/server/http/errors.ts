import "server-only";

import { NextResponse } from "next/server";

import { InvalidEnvironmentError, MissingEnvironmentError } from "@/env";
import type { ApiErrorResponse } from "@/types/analysis";

const DATABASE_CONFIGURATION_CODES = new Set(["28000", "28P01", "3D000"]);
const DATABASE_SCHEMA_CODES = new Set(["42P01", "42703"]);
const DATABASE_CONNECTION_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "EAI_AGAIN",
  "53300",
  "57P01",
  "57P02",
  "57P03",
]);

export type AppErrorOptions = {
  status?: number;
  code: string;
  message: string;
  retryable?: boolean;
  field?: string;
  headers?: HeadersInit;
  cause?: unknown;
};

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly field?: string;
  readonly headers?: HeadersInit;

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AppError";
    this.status = options.status ?? 500;
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.field = options.field;
    this.headers = options.headers;
  }
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const value = (error as { code?: unknown }).code;
  return typeof value === "string" ? value : undefined;
}

function isDatabaseUnavailableError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;

  const code = getErrorCode(error);
  if (code) {
    if (DATABASE_CONNECTION_CODES.has(code)) return true;
    if (/^08[0-9A-Z]{3}$/.test(code)) return true;
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (
      message.includes("timeout exceeded when trying to connect") ||
      message.includes("connection terminated") ||
      message.includes("connection refused") ||
      message.includes("getaddrinfo")
    ) {
      return true;
    }
  }

  return false;
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof MissingEnvironmentError || error instanceof InvalidEnvironmentError) {
    return new AppError({
      status: 503,
      code: "SERVICE_NOT_CONFIGURED",
      message:
        "The analysis service isn't configured correctly. Check .env.local and restart the server.",
      retryable: false,
      cause: error,
    });
  }

  const databaseCode = getErrorCode(error);

  if (databaseCode && DATABASE_CONFIGURATION_CODES.has(databaseCode)) {
    return new AppError({
      status: 503,
      code: "SERVICE_NOT_CONFIGURED",
      message:
        "The database connection isn't configured correctly. Check .env.local and restart the server.",
      retryable: false,
      cause: error,
    });
  }

  if (databaseCode && DATABASE_SCHEMA_CODES.has(databaseCode)) {
    return new AppError({
      status: 503,
      code: "DATABASE_NOT_MIGRATED",
      message: "The database schema isn't ready yet. Run the database migration and try again.",
      retryable: false,
      cause: error,
    });
  }

  if (isDatabaseUnavailableError(error)) {
    return new AppError({
      status: 503,
      code: "DATABASE_UNAVAILABLE",
      message: "The database is temporarily unavailable. Please try again shortly.",
      retryable: true,
      cause: error,
    });
  }

  return new AppError({
    status: 500,
    code: "INTERNAL_ERROR",
    message: "Something went wrong on the server. Please try again.",
    retryable: true,
    cause: error,
  });
}

export function logServerError(context: string, error: unknown, appError: AppError): void {
  if (error instanceof MissingEnvironmentError) {
    console.error(`[${context}] missing environment variable: ${error.variable}`);
    return;
  }

  if (error instanceof InvalidEnvironmentError) {
    console.error(
      `[${context}] invalid environment configuration: ${error.fields.join(", ") || "environment"}`,
    );
    return;
  }

  const name = error instanceof Error ? error.name : "UnknownError";
  console.error(`[${context}] ${appError.code} (${name})`);
}

export function jsonResponse<T>(
  body: T,
  init?: { status?: number; headers?: HeadersInit },
): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  return NextResponse.json(body, { status: init?.status ?? 200, headers });
}

export function errorResponse(error: unknown, context = "api"): NextResponse {
  const appError = toAppError(error);

  if (!(error instanceof AppError)) {
    logServerError(context, error, appError);
  }

  const body: ApiErrorResponse = {
    error: {
      code: appError.code,
      message: appError.message,
      retryable: appError.retryable,
      ...(appError.field ? { field: appError.field } : {}),
    },
  };

  const headers = new Headers(appError.headers);
  return jsonResponse(body, { status: appError.status, headers });
}
