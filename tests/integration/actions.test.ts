import { beforeEach, describe, expect, it, vi } from "vitest";

const cacheMocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
}));

const sessionMocks = vi.hoisted(() => ({
  getExistingSessionId: vi.fn(),
  isUuid: vi.fn((value: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  ),
}));

const rateLimitMocks = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(async () => undefined),
}));

const reportAnalysisMocks = vi.hoisted(() => ({
  runDeterministicAnalysisForReport: vi.fn(),
}));

const aiInsightsMocks = vi.hoisted(() => ({
  generateAiInsightsForReport: vi.fn(),
}));

vi.mock("next/cache", () => cacheMocks);
vi.mock("@/server/http/session", () => sessionMocks);
vi.mock("@/server/services/report-analysis", () => reportAnalysisMocks);
vi.mock("@/server/services/ai-insights", () => aiInsightsMocks);
vi.mock("@/server/http/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http/rate-limit")>();
  return {
    ...actual,
    enforceRateLimit: rateLimitMocks.enforceRateLimit,
  };
});

import {
  generateAiInsightsAction,
  runDeterministicAnalysisAction,
} from "@/app/report/[id]/actions";
import { AppError } from "@/server/http/errors";
import { RATE_LIMIT_POLICIES } from "@/server/http/rate-limit";
import type { ReportActionState } from "@/types/actions";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const IDLE_STATE: ReportActionState = { status: "idle" };

function actionFormData(reportId = REPORT_ID): FormData {
  const formData = new FormData();
  formData.set("reportId", reportId);
  return formData;
}

function rateLimitedError(seconds: number): AppError {
  return new AppError({
    status: 429,
    code: "RATE_LIMITED",
    message: `Too many requests. Please try again in ${seconds} seconds.`,
    retryable: true,
    headers: { "Retry-After": String(seconds) },
  });
}

describe("report server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sessionMocks.getExistingSessionId.mockResolvedValue("session-a");
    rateLimitMocks.enforceRateLimit.mockResolvedValue(undefined);
  });

  it("runs deterministic analysis for the verified session and revalidates the report", async () => {
    reportAnalysisMocks.runDeterministicAnalysisForReport.mockResolvedValue({
      status: "completed",
    });

    const state = await runDeterministicAnalysisAction(IDLE_STATE, actionFormData());

    expect(rateLimitMocks.enforceRateLimit).toHaveBeenCalledWith(
      RATE_LIMIT_POLICIES.runDeterministicAnalysis,
      "session:session-a",
    );
    expect(reportAnalysisMocks.runDeterministicAnalysisForReport).toHaveBeenCalledWith(
      REPORT_ID,
      "session-a",
    );
    expect(cacheMocks.revalidatePath).toHaveBeenCalledWith(`/report/${REPORT_ID}`);
    expect(state).toEqual({ status: "success", message: "Deterministic analysis finished." });
  });

  it("returns session feedback without rate limiting when no session cookie exists", async () => {
    sessionMocks.getExistingSessionId.mockResolvedValueOnce(null);

    const state = await runDeterministicAnalysisAction(IDLE_STATE, actionFormData());

    expect(state).toMatchObject({ status: "error", code: "SESSION_REQUIRED" });
    expect(rateLimitMocks.enforceRateLimit).not.toHaveBeenCalled();
    expect(reportAnalysisMocks.runDeterministicAnalysisForReport).not.toHaveBeenCalled();
  });

  it("returns action feedback without calling the service when deterministic analysis is rate limited", async () => {
    rateLimitMocks.enforceRateLimit.mockRejectedValueOnce(rateLimitedError(37));

    const state = await runDeterministicAnalysisAction(IDLE_STATE, actionFormData());

    expect(state).toEqual({
      status: "error",
      code: "RATE_LIMITED",
      message: "Too many requests. Please try again in 37 seconds.",
      retryAfterSeconds: 37,
    });
    expect(reportAnalysisMocks.runDeterministicAnalysisForReport).not.toHaveBeenCalled();
    expect(cacheMocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects invalid or unavailable report ids with safe feedback", async () => {
    const invalidState = await runDeterministicAnalysisAction(
      IDLE_STATE,
      actionFormData("not-a-uuid"),
    );
    expect(invalidState).toMatchObject({ status: "error", code: "INVALID_REPORT" });
    expect(reportAnalysisMocks.runDeterministicAnalysisForReport).not.toHaveBeenCalled();

    reportAnalysisMocks.runDeterministicAnalysisForReport.mockResolvedValueOnce(null);
    const missingState = await runDeterministicAnalysisAction(IDLE_STATE, actionFormData());
    expect(missingState).toMatchObject({ status: "error", code: "INVALID_REPORT" });
    expect(cacheMocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("maps unexpected deterministic analysis failures to safe feedback", async () => {
    reportAnalysisMocks.runDeterministicAnalysisForReport.mockRejectedValueOnce(
      new Error("raw secret upstream detail"),
    );

    const state = await runDeterministicAnalysisAction(IDLE_STATE, actionFormData());

    expect(state).toEqual({
      status: "error",
      code: "INTERNAL_ERROR",
      message: "Something went wrong on the server. Please try again.",
    });
    expect(JSON.stringify(state)).not.toContain("raw secret upstream detail");
    expect(console.error).toHaveBeenCalled();
  });

  it("runs AI insight generation and applies the AI-specific rate limit policy", async () => {
    aiInsightsMocks.generateAiInsightsForReport.mockResolvedValue({
      status: "available",
    });

    const state = await generateAiInsightsAction(IDLE_STATE, actionFormData());

    expect(rateLimitMocks.enforceRateLimit).toHaveBeenCalledWith(
      RATE_LIMIT_POLICIES.generateAiInsights,
      "session:session-a",
    );
    expect(aiInsightsMocks.generateAiInsightsForReport).toHaveBeenCalledWith(
      REPORT_ID,
      "session-a",
    );
    expect(cacheMocks.revalidatePath).toHaveBeenCalledWith(`/report/${REPORT_ID}`);
    expect(state).toEqual({ status: "success", message: "AI explanations saved." });
  });

  it("returns action feedback when AI insight generation is rate limited", async () => {
    rateLimitMocks.enforceRateLimit.mockRejectedValueOnce(rateLimitedError(240));

    const state = await generateAiInsightsAction(IDLE_STATE, actionFormData());

    expect(state).toEqual({
      status: "error",
      code: "RATE_LIMITED",
      message: "Too many requests. Please try again in 240 seconds.",
      retryAfterSeconds: 240,
    });
    expect(aiInsightsMocks.generateAiInsightsForReport).not.toHaveBeenCalled();
    expect(cacheMocks.revalidatePath).not.toHaveBeenCalled();
  });
});
