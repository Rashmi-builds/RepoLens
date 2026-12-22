import { connection } from "next/server";

import { AppError, errorResponse, jsonResponse } from "@/server/http/errors";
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

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await connection();

    const { id } = await context.params;
    if (!isUuid(id)) throw analysisNotFoundError();

    const sessionId = await getExistingSessionId();
    if (!sessionId) throw analysisNotFoundError();

    const report = await getAnalysisStatus(id, sessionId);
    if (!report) throw analysisNotFoundError();

    return jsonResponse({ report });
  } catch (error) {
    return errorResponse(error, "api.analyses.get");
  }
}
