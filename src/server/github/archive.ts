import "server-only";

import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";

import { extract, type Header } from "tar-stream";

import { AppError } from "@/server/http/errors";
import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";

import { getOctokit, isGitHubAuthenticated } from "./client";
import { GITHUB_ERROR_CODES, mapGitHubError } from "./errors";
import {
  SNAPSHOT_LIMITS,
  isIgnoredRepositoryPath,
  isMinifiedContent,
  isProbablyBinary,
  isSourceCandidate,
} from "./source-filter";
import type { ExtractedRepositorySnapshot } from "./types";

const ARCHIVE_TIMEOUT_MS = 45_000;

function tooLargeArchiveError(): AppError {
  return new AppError({
    status: 422,
    code: GITHUB_ERROR_CODES.repositoryTooLarge,
    message:
      "This repository archive is larger than the 20 MB Stage 2 limit. Try a smaller repository.",
    retryable: false,
  });
}

function tooLargeRepositoryError(message: string): AppError {
  return new AppError({
    status: 422,
    code: GITHUB_ERROR_CODES.repositoryTooLarge,
    message,
    retryable: false,
  });
}

function invalidArchiveError(cause?: unknown): AppError {
  return new AppError({
    status: 422,
    code: GITHUB_ERROR_CODES.archiveInvalid,
    message: "The repository archive couldn't be read safely, so it was skipped.",
    retryable: false,
    cause,
  });
}

function isWebReadableStream(value: unknown): value is ReadableStream<Uint8Array> {
  return (
    typeof value === "object" &&
    value !== null &&
    "getReader" in value &&
    typeof (value as { getReader?: unknown }).getReader === "function"
  );
}

/**
 * Downloads the tarball for an exact commit through Octokit and enforces the
 * compressed-byte limit while streaming. The archive stays in memory only.
 */
export async function downloadRepositoryArchive(
  owner: string,
  repo: string,
  commitSha: string,
): Promise<{ buffer: Buffer; archiveBytes: number }> {
  try {
    const response = await getOctokit().request("GET /repos/{owner}/{repo}/tarball/{ref}", {
      owner,
      repo,
      ref: commitSha,
      request: {
        signal: AbortSignal.timeout(ARCHIVE_TIMEOUT_MS),
        retries: 0,
        parseSuccessResponseBody: false,
        redirect: "follow",
      },
    });

    const stream = response.data as unknown;
    if (!isWebReadableStream(stream)) {
      throw new AppError({
        status: 502,
        code: GITHUB_ERROR_CODES.unavailable,
        message: "GitHub didn't return a repository archive. Please try again.",
        retryable: true,
      });
    }

    const declaredLength = Number(response.headers["content-length"]);
    if (Number.isFinite(declaredLength) && declaredLength > SNAPSHOT_LIMITS.maxArchiveBytes) {
      throw tooLargeArchiveError();
    }

    const reader = stream.getReader();
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        totalBytes += chunk.byteLength;

        if (totalBytes > SNAPSHOT_LIMITS.maxArchiveBytes) {
          await reader.cancel().catch(() => undefined);
          throw tooLargeArchiveError();
        }

        chunks.push(chunk);
      }
    } finally {
      reader.releaseLock();
    }

    if (totalBytes === 0) {
      throw new AppError({
        status: 502,
        code: GITHUB_ERROR_CODES.unavailable,
        message: "GitHub returned an empty repository archive. Please try again.",
        retryable: true,
      });
    }

    return {
      buffer: Buffer.concat(chunks, totalBytes),
      archiveBytes: totalBytes,
    };
  } catch (error) {
    throw mapGitHubError(error, { authenticated: isGitHubAuthenticated() });
  }
}

function splitArchivePath(rawName: string): string[] {
  if (rawName.includes("\0")) throw invalidArchiveError();

  const withoutDotSlash = rawName.replace(/^(?:\.\/)+/, "");
  if (withoutDotSlash.startsWith("/") || /^[A-Za-z]:/.test(withoutDotSlash)) {
    throw invalidArchiveError();
  }

  const segments = withoutDotSlash.split("/").filter((segment) => segment.length > 0);

  for (const segment of segments) {
    if (
      segment === "." ||
      segment === ".." ||
      segment.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(segment)
    ) {
      throw invalidArchiveError();
    }
  }

  return segments;
}

function toBuffer(chunk: unknown): Buffer {
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk);
  if (typeof chunk === "string") return Buffer.from(chunk);
  return Buffer.from(chunk as ArrayBufferLike);
}

/**
 * Extracts a GitHub tarball entirely in memory. Directories, symlinks,
 * hardlinks and other non-file entries are never followed. Every entry counts
 * toward the entry and uncompressed-byte limits, including ignored files.
 */
export async function extractRepositoryArchive(
  archiveBuffer: Buffer,
): Promise<ExtractedRepositorySnapshot> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const source = Readable.from(archiveBuffer);
    const gunzip = createGunzip();
    const extractor = extract();

    const tree: SnapshotTreeEntry[] = [];
    const sourceFiles: SnapshotSourceFile[] = [];
    let rootPrefix: string | null | undefined;
    let totalEntries = 0;
    let totalUncompressedBytes = 0;
    let fileCount = 0;
    let retainedBytes = 0;
    let treeTruncated = false;

    function cleanup(): void {
      source.unpipe();
      source.destroy();
      gunzip.destroy();
      extractor.destroy();
    }

    function fail(error: unknown): void {
      if (settled) return;
      settled = true;
      cleanup();

      if (error instanceof AppError) {
        reject(error);
        return;
      }

      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : undefined;

      if (code === "ERR_BUFFER_TOO_LARGE") {
        reject(
          tooLargeRepositoryError(
            "The repository expands beyond the 75 MB Stage 2 inspection limit. Try a smaller repository.",
          ),
        );
        return;
      }

      reject(invalidArchiveError(error));
    }

    function finish(): void {
      if (settled) return;
      settled = true;
      resolve({
        tree,
        sourceFiles,
        fileCount,
        sourceFileCount: sourceFiles.length,
        retainedBytes,
        treeTruncated,
      });
    }

    source.on("error", fail);
    gunzip.on("error", fail);
    extractor.on("error", fail);
    extractor.on("finish", finish);

    extractor.on("entry", (header: Header, stream, next) => {
      if (settled) return;

      let nextCalled = false;
      const finishEntry = (): void => {
        if (nextCalled) return;
        nextCalled = true;
        next();
      };

      try {
        totalEntries += 1;
        if (totalEntries > SNAPSHOT_LIMITS.maxEntries) {
          stream.resume();
          fail(
            tooLargeRepositoryError(
              "This repository has more than 8,000 entries, above the Stage 2 limit. Try a smaller repository.",
            ),
          );
          return;
        }

        const headerSize = Number.isFinite(header.size) ? Math.max(0, header.size) : 0;
        totalUncompressedBytes += headerSize;

        if (totalUncompressedBytes > SNAPSHOT_LIMITS.maxUncompressedBytes) {
          stream.resume();
          fail(
            tooLargeRepositoryError(
              "The repository expands beyond the 75 MB Stage 2 inspection limit. Try a smaller repository.",
            ),
          );
          return;
        }

        const segments = splitArchivePath(header.name);

        if (segments.length === 0) {
          stream.on("end", finishEntry);
          stream.on("error", fail);
          stream.resume();
          return;
        }

        if (rootPrefix === undefined) {
          if (segments.length >= 2) {
            rootPrefix = segments[0] ?? null;
          } else if (segments.length === 1 && header.type === "directory") {
            rootPrefix = segments[0] ?? null;
          } else {
            rootPrefix = null;
          }
        }

        let relativeSegments: string[];
        if (rootPrefix === null) {
          relativeSegments = segments;
        } else {
          if (segments[0] !== rootPrefix) {
            stream.resume();
            fail(invalidArchiveError());
            return;
          }
          relativeSegments = segments.slice(1);
        }

        if (header.type === "directory") {
          stream.on("end", finishEntry);
          stream.on("error", fail);
          stream.resume();
          return;
        }

        if (header.type !== "file" || relativeSegments.length === 0) {
          stream.resume();
          fail(invalidArchiveError());
          return;
        }

        const path = relativeSegments.join("/");

        if (isIgnoredRepositoryPath(path)) {
          stream.on("end", finishEntry);
          stream.on("error", fail);
          stream.resume();
          return;
        }

        fileCount += 1;

        const sourceCandidate = isSourceCandidate(path);
        const kind: SnapshotTreeEntry["kind"] = sourceCandidate ? "source" : "other";

        if (tree.length < SNAPSHOT_LIMITS.maxTreeEntries) {
          tree.push({ path, size: headerSize, kind });
        } else {
          treeTruncated = true;
        }

        let collectContent =
          sourceCandidate &&
          headerSize > 0 &&
          headerSize <= SNAPSHOT_LIMITS.maxSourceFileBytes &&
          sourceFiles.length < SNAPSHOT_LIMITS.maxSourceFiles &&
          retainedBytes + headerSize <= SNAPSHOT_LIMITS.maxRetainedBytes;

        const chunks: Buffer[] = [];
        let fileBytes = 0;

        stream.on("data", (rawChunk: unknown) => {
          if (settled) return;

          const chunk = toBuffer(rawChunk);
          fileBytes += chunk.byteLength;

          if (fileBytes > SNAPSHOT_LIMITS.maxSourceFileBytes) {
            collectContent = false;
            chunks.length = 0;
          }

          if (collectContent) {
            chunks.push(chunk);
          }
        });

        stream.on("error", fail);

        stream.on("end", () => {
          if (settled) return;

          try {
            if (collectContent && fileBytes > 0) {
              const contentBuffer = Buffer.concat(chunks, fileBytes);

              if (!isProbablyBinary(contentBuffer)) {
                let decoded: string | null = null;
                try {
                  decoded = new TextDecoder("utf-8", { fatal: true }).decode(contentBuffer);
                } catch {
                  decoded = null;
                }

                const canStore =
                  decoded !== null &&
                  !isMinifiedContent(decoded) &&
                  sourceFiles.length < SNAPSHOT_LIMITS.maxSourceFiles &&
                  retainedBytes + fileBytes <= SNAPSHOT_LIMITS.maxRetainedBytes;

                if (canStore && decoded !== null) {
                  sourceFiles.push({
                    path,
                    size: fileBytes,
                    content: decoded,
                  });
                  retainedBytes += fileBytes;
                }
              }
            }

            finishEntry();
          } catch (error) {
            fail(error);
          }
        });
      } catch (error) {
        stream.resume();
        fail(error);
      }
    });

    source.pipe(gunzip);
    gunzip.pipe(extractor);
  });
}
