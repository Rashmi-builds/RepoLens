import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/server/http/errors";
import type { AnalysisHistoryPageDto, AnalysisHistoryResponse } from "@/types/history";

const nextServerMocks = vi.hoisted(() => ({
  connection: vi.fn(async () => undefined),
}));

const sessionMocks = vi.hoisted(() => ({
  getExistingSessionId: vi.fn(),
  getOrCreateSession: vi.fn(),
}));

const historyServiceMocks = vi.hoisted(() => ({
  getAnalysisHistoryPage: vi.fn(),
}));

const ingestionMocks = vi.hoisted(() => ({
  createQueuedAnalysis: vi.fn(),
  processAnalysisReport: vi.fn(),
}));

const rateLimitMocks = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(async () => undefined),
  getClientIp: vi.fn(() => "local"),
  getRequestRateLimitIdentifier: vi.fn((_request: Request, sessionId: string | null) =>
    sessionId ? `session:${sessionId}` : "ip:local",
  ),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    connection: nextServerMocks.connection,
  };
});
vi.mock("@/server/http/session", () => sessionMocks);
vi.mock("@/server/services/history", () => historyServiceMocks);
vi.mock("@/server/services/ingestion", () => ingestionMocks);
vi.mock("@/server/http/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/http/rate-limit")>();
  return {
    ...actual,
    ...rateLimitMocks,
  };
});

import { GET } from "@/app/api/analyses/route";
import { RATE_LIMIT_POLICIES } from "@/server/http/rate-limit";

const EMPTY_PAGE: AnalysisHistoryPageDto = {
  reports: [],
  pagination: {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    hasPrevious: false,
    hasNext: false,
  },
  filters: {
    query: "",
    status: "all",
    sort: "newest",
  },
  hasAnyReports: false,
};

function makeReport(id: string, owner: string, name: string) {
  return {
    id,
    repositoryOwner: owner,
    repositoryName: name,
    fullName: `${owner}/${name}`,
    status: "completed" as const,
    stage: "completed" as const,
    error: null,
    analysis: {
      status: "completed" as const,
      scoreValue: 90,
      scoreMax: 100,
      findingCount: 1,
    },
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:05:00.000Z",
    startedAt: "2026-01-01T10:01:00.000Z",
    completedAt: "2026-01-01T10:05:00.000Z",
  };
}

function historyRequest(path = "/api/analyses") {
  return new Request(`http://localhost:3000${path}`, { method: "GET" });
}

describe("GET /api/analyses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nextServerMocks.connection.mockResolvedValue(undefined);
    sessionMocks.getExistingSessionId.mockResolvedValue(null);
    historyServiceMocks.getAnalysisHistoryPage.mockResolvedValue(EMPTY_PAGE);
    rateLimitMocks.enforceRateLimit.mockResolvedValue(undefined);
  });

  it("returns an empty no-store history for a browser without a session and never creates a cookie", async () => {
    const response = await GET(
      historyRequest("/api/analyses?q=Repo&status=completed&sort=name&page=2&limit=25"),
    );
    const body = (await response.json()) as AnalysisHistoryResponse;

    expect(nextServerMocks.connection).toHaveBeenCalledTimes(1);
    expect(rateLimitMocks.enforceRateLimit).toHaveBeenCalledWith(
      RATE_LIMIT_POLICIES.listHistory,
      "ip:local",
    );
    expect(historyServiceMocks.getAnalysisHistoryPage).toHaveBeenCalledWith(null, {
      query: "Repo",
      status: "completed",
      sort: "name",
      page: 2,
      pageSize: 25,
    });
    expect(sessionMocks.getOrCreateSession).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(body).toEqual({
      reports: [],
      pagination: EMPTY_PAGE.pagination,
      filters: EMPTY_PAGE.filters,
    });
    expect(body).not.toHaveProperty("hasAnyReports");
    expect(body).not.toHaveProperty("sessionId");
  });

  it("preserves applied filters and returns only the API response fields", async () => {
    sessionMocks.getExistingSessionId.mockResolvedValue("session-a");
    const page: AnalysisHistoryPageDto = {
      ...EMPTY_PAGE,
      reports: [makeReport("report-a", "octocat", "hello-world")],
      pagination: {
        page: 2,
        pageSize: 25,
        total: 26,
        totalPages: 2,
        hasPrevious: true,
        hasNext: false,
      },
      filters: { query: "hello", status: "completed", sort: "name" },
      hasAnyReports: true,
    };
    historyServiceMocks.getAnalysisHistoryPage.mockResolvedValue(page);

    const response = await GET(
      historyRequest("/api/analyses?q=hello&status=completed&sort=name&page=2&limit=25"),
    );
    const body = (await response.json()) as AnalysisHistoryResponse;

    expect(rateLimitMocks.enforceRateLimit).toHaveBeenCalledWith(
      RATE_LIMIT_POLICIES.listHistory,
      "session:session-a",
    );
    expect(historyServiceMocks.getAnalysisHistoryPage).toHaveBeenCalledWith("session-a", {
      query: "hello",
      status: "completed",
      sort: "name",
      page: 2,
      pageSize: 25,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(body).toEqual({
      reports: page.reports,
      pagination: page.pagination,
      filters: page.filters,
    });
  });

  it("isolates sessions and ignores session identifiers supplied in the URL or headers", async () => {
    sessionMocks.getExistingSessionId
      .mockResolvedValueOnce("session-a")
      .mockResolvedValueOnce("session-b");
    historyServiceMocks.getAnalysisHistoryPage.mockImplementation(
      async (sessionId: string | null) => ({
        ...EMPTY_PAGE,
        reports:
          sessionId === "session-a"
            ? [makeReport("report-a", "octocat", "hello-world")]
            : [makeReport("report-b", "other", "private-project")],
        pagination: {
          ...EMPTY_PAGE.pagination,
          total: 1,
        },
        hasAnyReports: true,
      }),
    );

    const responseA = await GET(
      new Request("http://localhost:3000/api/analyses?sessionId=session-b&q=", {
        method: "GET",
        headers: { "x-session-id": "session-b" },
      }),
    );
    const responseB = await GET(historyRequest("/api/analyses"));

    expect(historyServiceMocks.getAnalysisHistoryPage.mock.calls.map((call) => call[0])).toEqual([
      "session-a",
      "session-b",
    ]);
    expect(historyServiceMocks.getAnalysisHistoryPage.mock.calls[0]?.[1]).toMatchObject({
      query: "",
      status: "all",
      sort: "newest",
      page: 1,
      pageSize: 10,
    });
    expect(sessionMocks.getOrCreateSession).not.toHaveBeenCalled();

    const bodyA = (await responseA.json()) as AnalysisHistoryResponse;
    const bodyB = (await responseB.json()) as AnalysisHistoryResponse;
    expect(bodyA.reports.map((report) => report.id)).toEqual(["report-a"]);
    expect(bodyB.reports.map((report) => report.id)).toEqual(["report-b"]);
    expect(JSON.stringify(bodyA)).not.toContain("report-b");
    expect(JSON.stringify(bodyB)).not.toContain("report-a");
  });

  it.each([
    ["/api/analyses?status=unknown", "status"],
    ["/api/analyses?q=one&q=two", "q"],
    ["/api/analyses?page=0", "page"],
    ["/api/analyses?limit=51", "limit"],
    ["/api/analyses?sort=popular", "sort"],
  ])("returns a safe 400 for invalid query %s", async (path, field) => {
    const response = await GET(historyRequest(path));
    const body = (await response.json()) as {
      error: { code: string; field?: string; message: string; retryable: boolean };
    };

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(historyServiceMocks.getAnalysisHistoryPage).not.toHaveBeenCalled();
    expect(sessionMocks.getOrCreateSession).not.toHaveBeenCalled();
    expect(body.error).toMatchObject({
      code: "INVALID_QUERY",
      field,
      retryable: false,
    });
    expect(body.error.message.length).toBeGreaterThan(0);
  });

  it("returns a safe no-store 429 with Retry-After when history reading is rate limited", async () => {
    sessionMocks.getExistingSessionId.mockResolvedValue("session-a");
    rateLimitMocks.enforceRateLimit.mockRejectedValueOnce(
      new AppError({
        status: 429,
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again in 42 seconds.",
        retryable: true,
        headers: { "Retry-After": "42" },
      }),
    );

    const response = await GET(historyRequest());
    const body = (await response.json()) as {
      error: { code: string; message: string; retryable: boolean };
    };

    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("42");
    expect(historyServiceMocks.getAnalysisHistoryPage).not.toHaveBeenCalled();
    expect(body).toEqual({
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again in 42 seconds.",
        retryable: true,
      },
    });
  });

  it("maps service failures to safe cached-disabled error responses", async () => {
    sessionMocks.getExistingSessionId.mockResolvedValue("session-a");
    historyServiceMocks.getAnalysisHistoryPage.mockRejectedValue(
      new AppError({
        status: 503,
        code: "DATABASE_UNAVAILABLE",
        message: "The database is temporarily unavailable. Please try again shortly.",
        retryable: true,
      }),
    );

    const response = await GET(historyRequest());
    const body = (await response.json()) as {
      error: { code: string; message: string; retryable: boolean };
    };

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "The database is temporarily unavailable. Please try again shortly.",
        retryable: true,
      },
    });
  });
});
