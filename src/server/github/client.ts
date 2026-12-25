import "server-only";

import { Octokit } from "octokit";

import { getGitHubToken } from "@/env";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

let cachedClient: Octokit | undefined;

export function isGitHubAuthenticated(): boolean {
  return Boolean(getGitHubToken());
}

/**
 * GitHub API access is pinned to GitHub in normal deployments. Playwright may
 * redirect it only when E2E_TEST_MODE is explicitly enabled and the target is
 * a loopback HTTP(S) server with no credentials, path, query, or fragment.
 * Keeping this guard here prevents test configuration from reaching GitHub.
 */
export function resolveGitHubApiBaseUrl(
  source: NodeJS.ProcessEnv = process.env,
): string | undefined {
  if (source.E2E_TEST_MODE !== "1") return undefined;

  const rawBaseUrl = source.GITHUB_API_BASE_URL?.trim();
  if (!rawBaseUrl) {
    throw new Error("GITHUB_API_BASE_URL is required when E2E_TEST_MODE=1.");
  }

  let url: URL;
  try {
    url = new URL(rawBaseUrl);
  } catch {
    throw new Error("GITHUB_API_BASE_URL must be a valid loopback URL when E2E_TEST_MODE=1.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("GITHUB_API_BASE_URL must use http or https when E2E_TEST_MODE=1.");
  }

  if (!LOOPBACK_HOSTNAMES.has(url.hostname.toLowerCase())) {
    throw new Error("GITHUB_API_BASE_URL must point to a loopback host when E2E_TEST_MODE=1.");
  }

  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "")
  ) {
    throw new Error(
      "GITHUB_API_BASE_URL must be an origin without credentials, path, query, or fragment.",
    );
  }

  return url.origin;
}

/**
 * Octokit handles GitHub API requests only. It is anonymous by default; an
 * optional GITHUB_TOKEN raises the REST limit when configured.
 */
export function getOctokit(): Octokit {
  if (!cachedClient) {
    const token = getGitHubToken();
    const baseUrl = resolveGitHubApiBaseUrl();
    cachedClient = new Octokit({
      ...(token ? { auth: token } : {}),
      ...(baseUrl ? { baseUrl } : {}),
      userAgent: "RepoLens/0.1",
    });
  }

  return cachedClient;
}
