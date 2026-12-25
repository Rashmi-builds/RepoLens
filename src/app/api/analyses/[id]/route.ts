import { connection } from "next/server";

import { AppError, errorResponse, jsonResponse } from "@/server/http/errors";
import {
  RATE_LIMIT_POLICIES,
  enforceRateLimit,
  getRequestRateLimitIdentifier,
} from "@/server/http/rate-limit";
import { getExistingSessionId, isUuid } from "@/server/http/session";
import { getAnalysisStatus } from "@/server/services/ingestion";

function analysisNotFoundError(): AppError {
  return new AppError({
    status: 404,
    code: "ANALYSIS_NOT_FOUND",
    message: "Analysis not found.",
    retryable: false,
  });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await connection();

    const sessionId = await getExistingSessionId();
    await enforceRateLimit(
      RATE_LIMIT_POLICIES.pollStatus,
      getRequestRateLimitIdentifier(request, sessionId),
    );

    const { id } = await context.params;
    if (!isUuid(id)) throw analysisNotFoundError();

    if (!sessionId) throw analysisNotFoundError();

    const report = await getAnalysisStatus(id, sessionId);
    if (!report) throw analysisNotFoundError();

    return jsonResponse({ report });
  } catch (error) {
    return errorResponse(error, "api.analyses.get");
  }
}
