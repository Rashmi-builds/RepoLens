import "server-only";

import { Octokit } from "octokit";

import { getGitHubToken } from "@/env";

let cachedClient: Octokit | undefined;

export function isGitHubAuthenticated(): boolean {
  return Boolean(getGitHubToken());
}

/**
 * Octokit handles GitHub API requests only. It is anonymous by default; an
 * optional GITHUB_TOKEN raises the REST limit when configured.
 */
export function getOctokit(): Octokit {
  if (!cachedClient) {
    const token = getGitHubToken();
    cachedClient = new Octokit({
      ...(token ? { auth: token } : {}),
      userAgent: "RepoLens/0.1",
    });
  }

  return cachedClient;
}
