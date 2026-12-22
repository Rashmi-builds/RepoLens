import { z } from "zod";

export const EMPTY_REPOSITORY_URL_MESSAGE = "Paste a public GitHub repository URL to continue.";
export const INVALID_REPOSITORY_URL_MESSAGE =
  "Use a GitHub repository link, like https://github.com/owner/repo.";
export const LONG_REPOSITORY_URL_MESSAGE = "That repository URL is too long.";

const MAX_URL_LENGTH = 2048;

const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPOSITORY_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

export type ParsedRepositoryUrl = {
  owner: string;
  name: string;
  fullName: string;
  htmlUrl: string;
};

/**
 * Parses a public GitHub repository URL into a validated owner/name pair.
 * Only the canonical host is accepted; GitHub API URLs are always rebuilt
 * from the validated owner and name, never from the raw input.
 */
export function parseGitHubRepositoryUrl(rawValue: string): ParsedRepositoryUrl | null {
  const value = rawValue.trim();
  if (!value || value.length > MAX_URL_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;

  const segments = url.pathname.split("/").filter(Boolean);
  const rawOwner = segments[0];
  const rawName = segments[1];
  if (!rawOwner || !rawName) return null;

  if (!OWNER_PATTERN.test(rawOwner)) return null;

  const name = rawName.replace(/\.git$/i, "");
  if (!name || name === "." || name === ".." || !REPOSITORY_PATTERN.test(name)) {
    return null;
  }

  return {
    owner: rawOwner,
    name,
    fullName: `${rawOwner}/${name}`,
    htmlUrl: `https://github.com/${rawOwner}/${name}`,
  };
}

const repositoryUrlStringSchema = z
  .string()
  .trim()
  .min(1, EMPTY_REPOSITORY_URL_MESSAGE)
  .max(MAX_URL_LENGTH, LONG_REPOSITORY_URL_MESSAGE);

export const repositoryUrlSchema = z.preprocess(
  (value) => (typeof value === "string" ? value : ""),
  repositoryUrlStringSchema.transform((value, ctx) => {
    const parsed = parseGitHubRepositoryUrl(value);

    if (!parsed) {
      ctx.addIssue({
        code: "custom",
        message: INVALID_REPOSITORY_URL_MESSAGE,
      });
      return z.NEVER;
    }

    return parsed;
  }),
);
