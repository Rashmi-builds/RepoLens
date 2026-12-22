import { after, connection } from "next/server";

import { errorResponse, jsonResponse } from "@/server/http/errors";
import { getOrCreateSession } from "@/server/http/session";
import { parseCreateAnalysisBody, readJsonBody } from "@/server/http/validation";
import { createQueuedAnalysis, processAnalysisReport } from "@/server/services/ingestion";

export async function POST(request: Request) {
  try {
    await connection();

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
