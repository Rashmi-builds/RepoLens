import "server-only";

import { RequestError } from "octokit";

import { AppError } from "@/server/http/errors";

import { getOctokit, isGitHubAuthenticated } from "./client";
import { GITHUB_ERROR_CODES, mapGitHubError } from "./errors";
import { SNAPSHOT_LIMITS } from "./source-filter";
import type { RepositoryMetadata } from "./types";

const METADATA_TIMEOUT_MS = 15_000;

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function tooLargeError(): AppError {
  return new AppError({
    status: 422,
    code: GITHUB_ERROR_CODES.repositoryTooLarge,
    message: "This repository is larger than the 30 MB Stage 2 limit. Try a smaller repository.",
    retryable: false,
  });
}

function emptyRepositoryError(): AppError {
  return new AppError({
    status: 422,
    code: GITHUB_ERROR_CODES.repositoryEmpty,
    message: "This repository is empty, so there is nothing to analyze yet.",
    retryable: false,
  });
}

export async function fetchRepositoryMetadata(
  owner: string,
  repo: string,
): Promise<RepositoryMetadata> {
  try {
    const { data } = await getOctokit().rest.repos.get({
      owner,
      repo,
      request: {
        signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
        retries: 0,
      },
    });

    if (data.private) {
      throw new AppError({
        status: 422,
        code: GITHUB_ERROR_CODES.repositoryNotPublic,
        message: "Only public repositories can be analyzed.",
        retryable: false,
      });
    }

    if (data.size > SNAPSHOT_LIMITS.maxRepositorySizeKb) {
      throw tooLargeError();
    }

    const githubId = Number(data.id);
    if (!Number.isSafeInteger(githubId) || githubId <= 0) {
      throw new AppError({
        status: 502,
        code: GITHUB_ERROR_CODES.unavailable,
        message: "GitHub returned an unexpected repository identifier. Please try again.",
        retryable: true,
      });
    }

    return {
      githubId,
      owner: data.owner.login,
      name: data.name,
      fullName: data.full_name,
      htmlUrl: data.html_url,
      description: data.description ?? null,
      defaultBranch: data.default_branch || "main",
      primaryLanguage: data.language ?? null,
      license: data.license?.spdx_id ?? data.license?.name ?? null,
      topics: data.topics ?? [],
      stars: data.stargazers_count,
      forks: data.forks_count,
      isArchived: data.archived,
      isFork: data.fork,
      pushedAt: parseDate(data.pushed_at),
      githubCreatedAt: parseDate(data.created_at),
      sizeKb: data.size,
    };
  } catch (error) {
    throw mapGitHubError(error, { authenticated: isGitHubAuthenticated() });
  }
}

export async function fetchDefaultBranchCommit(
  owner: string,
  repo: string,
  defaultBranch: string,
  sizeKb: number,
): Promise<string> {
  try {
    const { data } = await getOctokit().rest.repos.getCommit({
      owner,
      repo,
      ref: defaultBranch,
      request: {
        signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
        retries: 0,
      },
    });

    if (!/^[0-9a-f]{40}$/i.test(data.sha)) {
      throw new AppError({
        status: 502,
        code: GITHUB_ERROR_CODES.unavailable,
        message: "GitHub returned an unexpected commit reference. Please try again.",
        retryable: true,
      });
    }

    return data.sha;
  } catch (error) {
    if (error instanceof RequestError) {
      const message = error.message.toLowerCase();
      if (
        (error.status === 409 && message.includes("empty")) ||
        (error.status === 404 && (message.includes("empty") || sizeKb === 0))
      ) {
        throw emptyRepositoryError();
      }
    }

    throw mapGitHubError(error, { authenticated: isGitHubAuthenticated() });
  }
}
