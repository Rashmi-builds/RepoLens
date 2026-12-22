import "server-only";

import { RequestError } from "octokit";

import { AppError } from "@/server/http/errors";

export const GITHUB_ERROR_CODES = {
  repositoryNotFound: "REPOSITORY_NOT_FOUND",
  repositoryNotPublic: "REPOSITORY_NOT_PUBLIC",
  repositoryEmpty: "REPOSITORY_EMPTY",
  repositoryTooLarge: "REPOSITORY_TOO_LARGE",
  rateLimited: "GITHUB_RATE_LIMITED",
  unavailable: "GITHUB_UNAVAILABLE",
  timeout: "GITHUB_TIMEOUT",
  accessDenied: "GITHUB_ACCESS_DENIED",
  requestFailed: "GITHUB_REQUEST_FAILED",
  archiveInvalid: "ARCHIVE_INVALID",
} as const;

type ResponseHeaders = Record<string, string | number | undefined> | undefined;

function readHeader(headers: ResponseHeaders, name: string): string | undefined {
  if (!headers) return undefined;
  const value = headers[name] ?? headers[name.toLowerCase()];
  return value === undefined ? undefined : String(value);
}

function parseRateLimitDelaySeconds(headers: ResponseHeaders): number | undefined {
  const retryAfter = Number(readHeader(headers, "retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.ceil(retryAfter);
  }

  if (readHeader(headers, "x-ratelimit-remaining") === "0") {
    const resetEpochSeconds = Number(readHeader(headers, "x-ratelimit-reset"));
    if (Number.isFinite(resetEpochSeconds) && resetEpochSeconds > 0) {
      return Math.max(0, Math.ceil(resetEpochSeconds - Date.now() / 1000));
    }
  }

  return undefined;
}

function formatWait(seconds: number | undefined): string | null {
  if (seconds === undefined) return null;
  if (seconds < 90) return "about a minute";
  return `about ${Math.ceil(seconds / 60)} minutes`;
}

function rateLimitError(authenticated: boolean, delaySeconds: number | undefined): AppError {
  const wait = formatWait(delaySeconds);
  const retryMessage = wait ? `Try again in ${wait}.` : "Try again later.";
  const message = authenticated
    ? `GitHub's API rate limit was reached. ${retryMessage}`
    : `GitHub's anonymous request limit (60 per hour) was reached. ${retryMessage} You can optionally add a free read-only GitHub token to .env.local and restart.`;

  return new AppError({
    status: 429,
    code: GITHUB_ERROR_CODES.rateLimited,
    message,
    retryable: true,
    headers: delaySeconds === undefined ? undefined : { "Retry-After": String(delaySeconds) },
  });
}

function looksLikeRateLimit(status: number, headers: ResponseHeaders, message: string): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;

  return (
    readHeader(headers, "retry-after") !== undefined ||
    readHeader(headers, "x-ratelimit-remaining") === "0" ||
    message.includes("rate limit") ||
    message.includes("abuse")
  );
}

export function mapGitHubError(error: unknown, options: { authenticated: boolean }): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof RequestError) {
    const status = error.status;
    const headers = error.response?.headers as ResponseHeaders;
    const message = error.message.toLowerCase();
    const causeName = error.cause instanceof Error ? error.cause.name : undefined;

    if (looksLikeRateLimit(status, headers, message)) {
      return rateLimitError(options.authenticated, parseRateLimitDelaySeconds(headers));
    }

    if (status === 404 || status === 410) {
      return new AppError({
        status: 404,
        code: GITHUB_ERROR_CODES.repositoryNotFound,
        message: "Repository not found. Check the link or make sure the repository is public.",
        retryable: false,
        cause: error,
      });
    }

    if (status === 451) {
      return new AppError({
        status: 422,
        code: GITHUB_ERROR_CODES.repositoryNotFound,
        message: "This repository isn't available from GitHub.",
        retryable: false,
        cause: error,
      });
    }

    if (status === 409 && message.includes("empty")) {
      return new AppError({
        status: 422,
        code: GITHUB_ERROR_CODES.repositoryEmpty,
        message: "This repository is empty, so there is nothing to analyze yet.",
        retryable: false,
        cause: error,
      });
    }

    if (status === 403) {
      return new AppError({
        status: 403,
        code: GITHUB_ERROR_CODES.accessDenied,
        message: "GitHub refused access to this repository. Make sure it is public and try again.",
        retryable: false,
        cause: error,
      });
    }

    if (status >= 500) {
      if (causeName === "TimeoutError" || causeName === "AbortError") {
        return new AppError({
          status: 504,
          code: GITHUB_ERROR_CODES.timeout,
          message: "GitHub took too long to respond. Please try again.",
          retryable: true,
          cause: error,
        });
      }

      return new AppError({
        status: 502,
        code: GITHUB_ERROR_CODES.unavailable,
        message: "GitHub is temporarily unavailable. Please try again shortly.",
        retryable: true,
        cause: error,
      });
    }

    return new AppError({
      status: 502,
      code: GITHUB_ERROR_CODES.requestFailed,
      message: "GitHub couldn't complete this request. Please try again.",
      retryable: false,
      cause: error,
    });
  }

  if (error instanceof Error) {
    const name = error.name.toLowerCase();
    const message = error.message.toLowerCase();

    if (name === "timeouterror" || name === "aborterror" || message.includes("timeout")) {
      return new AppError({
        status: 504,
        code: GITHUB_ERROR_CODES.timeout,
        message: "GitHub took too long to respond. Please try again.",
        retryable: true,
        cause: error,
      });
    }

    return new AppError({
      status: 502,
      code: GITHUB_ERROR_CODES.unavailable,
      message: "GitHub is temporarily unavailable. Please try again shortly.",
      retryable: true,
      cause: error,
    });
  }

  return new AppError({
    status: 502,
    code: GITHUB_ERROR_CODES.unavailable,
    message: "GitHub is temporarily unavailable. Please try again shortly.",
    retryable: true,
    cause: error,
  });
}
