import { after, connection } from "next/server";

import { parseAnalysisHistoryParams, searchParamsToRecord } from "@/lib/analysis-history";
import { AppError, errorResponse, jsonResponse } from "@/server/http/errors";
import {
  RATE_LIMIT_POLICIES,
  enforceRateLimit,
  getClientIp,
  getRequestRateLimitIdentifier,
} from "@/server/http/rate-limit";
import { getExistingSessionId, getOrCreateSession } from "@/server/http/session";
import { parseCreateAnalysisBody, readJsonBody } from "@/server/http/validation";
import { getAnalysisHistoryPage } from "@/server/services/history";
import { createQueuedAnalysis, processAnalysisReport } from "@/server/services/ingestion";
import type { AnalysisHistoryResponse } from "@/types/history";

function invalidAnalysisHistoryQuery(field: string, message: string): AppError {
  return new AppError({
    status: 400,
    code: "INVALID_QUERY",
    message,
    field,
    retryable: false,
  });
}

export async function GET(request: Request) {
  try {
    await connection();

    const sessionId = await getExistingSessionId();
    await enforceRateLimit(
      RATE_LIMIT_POLICIES.listHistory,
      getRequestRateLimitIdentifier(request, sessionId),
    );

    const parsed = parseAnalysisHistoryParams(
      searchParamsToRecord(new URL(request.url).searchParams),
    );
    if (!parsed.ok) {
      throw invalidAnalysisHistoryQuery(parsed.field, parsed.message);
    }

    const page = await getAnalysisHistoryPage(sessionId, parsed.query);

    const body: AnalysisHistoryResponse = {
      reports: page.reports,
      pagination: page.pagination,
      filters: page.filters,
    };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error, "api.analyses.list");
  }
}

export async function POST(request: Request) {
  try {
    await connection();
    await enforceRateLimit(RATE_LIMIT_POLICIES.createAnalysis, `ip:${getClientIp(request)}`);

    const body = await readJsonBody(request);
    const { url } = parseCreateAnalysisBody(body);
    const session = await getOrCreateSession();

    const report = await createQueuedAnalysis(url, session.sessionId);

    after(async () => {
      await processAnalysisReport(report.id);
    });

    const response = jsonResponse({ report }, { status: 202 });
    if (session.cookie) {
      response.cookies.set(session.cookie.name, session.cookie.value, session.cookie.options);
    }
    return response;
  } catch (error) {
    return errorResponse(error, "api.analyses.create");
  }
}
