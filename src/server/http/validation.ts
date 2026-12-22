import "server-only";

import { z } from "zod";

import {
  EMPTY_REPOSITORY_URL_MESSAGE,
  repositoryUrlSchema,
  type ParsedRepositoryUrl,
} from "@/lib/repository-url";
import { AppError } from "@/server/http/errors";

const MAX_BODY_BYTES = 8 * 1024;
const JSON_OBJECT_SCHEMA = z.object({
  url: repositoryUrlSchema,
});

function payloadTooLargeError(): AppError {
  return new AppError({
    status: 413,
    code: "PAYLOAD_TOO_LARGE",
    message: "The request body is too large.",
  });
}

export async function readJsonBody(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    throw new AppError({
      status: 415,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Send requests as JSON with Content-Type: application/json.",
    });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw payloadTooLargeError();
  }

  if (!request.body) {
    throw new AppError({
      status: 400,
      code: "INVALID_REQUEST",
      message: "Send a JSON body with a repository URL.",
    });
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw payloadTooLargeError();
      }

      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError({
      status: 400,
      code: "INVALID_JSON",
      message: "Send valid JSON with a repository URL.",
    });
  }
}

export function parseCreateAnalysisBody(body: unknown): { url: ParsedRepositoryUrl } {
  const result = JSON_OBJECT_SCHEMA.safeParse(body);

  if (!result.success) {
    const issue = result.error.issues[0];
    const isUrlField = issue?.path[0] === "url";

    throw new AppError({
      status: 400,
      code: isUrlField ? "INVALID_REPOSITORY_URL" : "INVALID_REQUEST",
      message: isUrlField
        ? (issue?.message ?? EMPTY_REPOSITORY_URL_MESSAGE)
        : "Send a JSON body with a repository URL, like https://github.com/owner/repo.",
      field: isUrlField ? "url" : undefined,
    });
  }

  return { url: result.data.url };
}
