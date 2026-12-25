"use server";

import { revalidatePath } from "next/cache";

import { AppError, logServerError, toAppError } from "@/server/http/errors";
import {
  RATE_LIMIT_POLICIES,
  enforceRateLimit,
  getRetryAfterSeconds,
} from "@/server/http/rate-limit";
import { getExistingSessionId, isUuid } from "@/server/http/session";
import { generateAiInsightsForReport } from "@/server/services/ai-insights";
import { runDeterministicAnalysisForReport } from "@/server/services/report-analysis";
import type { ReportActionState } from "@/types/actions";

function actionErrorState(error: unknown, context: string): ReportActionState {
  const appError = toAppError(error);

  if (!(error instanceof AppError)) {
    logServerError(context, error, appError);
  }

  if (appError.code === "RATE_LIMITED") {
    return {
      status: "error",
      code: appError.code,
      message: appError.message,
      retryAfterSeconds: getRetryAfterSeconds(appError),
    };
  }

  return {
    status: "error",
    code: appError.code,
    message: appError.message,
  };
}

function invalidReportState(): ReportActionState {
  return {
    status: "error",
    code: "INVALID_REPORT",
    message: "This report is unavailable. Return to the analyzer and open a stored report.",
  };
}

export async function runDeterministicAnalysisAction(
  _previousState: ReportActionState,
  formData: FormData,
): Promise<ReportActionState> {
  try {
    const sessionId = await getExistingSessionId();
    if (!sessionId) {
      return {
        status: "error",
        code: "SESSION_REQUIRED",
        message: "Your session is unavailable. Reload the report page and try again.",
      };
    }

    await enforceRateLimit(RATE_LIMIT_POLICIES.runDeterministicAnalysis, `session:${sessionId}`);

    const reportId = formData.get("reportId");
    if (typeof reportId !== "string" || !isUuid(reportId)) return invalidReportState();

    const result = await runDeterministicAnalysisForReport(reportId, sessionId);
    if (!result) return invalidReportState();

    revalidatePath(`/report/${reportId}`);
    return { status: "success", message: "Deterministic analysis finished." };
  } catch (error) {
    return actionErrorState(error, "action.report.analyze");
  }
}

export async function generateAiInsightsAction(
  _previousState: ReportActionState,
  formData: FormData,
): Promise<ReportActionState> {
  try {
    const sessionId = await getExistingSessionId();
    if (!sessionId) {
      return {
        status: "error",
        code: "SESSION_REQUIRED",
        message: "Your session is unavailable. Reload the report page and try again.",
      };
    }

    await enforceRateLimit(RATE_LIMIT_POLICIES.generateAiInsights, `session:${sessionId}`);

    const reportId = formData.get("reportId");
    if (typeof reportId !== "string" || !isUuid(reportId)) return invalidReportState();

    const result = await generateAiInsightsForReport(reportId, sessionId);
    if (!result) return invalidReportState();

    revalidatePath(`/report/${reportId}`);
    return { status: "success", message: "AI explanations saved." };
  } catch (error) {
    return actionErrorState(error, "action.report.ai-insights");
  }
}
