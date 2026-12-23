import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AnalysisHistoryProjection } from "@/types/history";

const queryMocks = vi.hoisted(() => ({
  countAnalysisReportsForSession: vi.fn(),
  getAnalysisHistorySummaryForSession: vi.fn(),
  listAnalysisReportsForSession: vi.fn(),
  markStaleReportsFailedForSession: vi.fn(),
}));

vi.mock("@/server/db/queries", () => queryMocks);
vi.mock("@/server/services/ingestion", () => ({
  STALE_AFTER_MS: 3 * 60 * 1000,
}));

import { getAnalysisHistoryPage, getDashboardPageData } from "@/server/services/history";

const EMPTY_SUMMARY = {
  totalReports: 0,
  ingestionCompleted: 0,
  analysesCompleted: 0,
  inProgress: 0,
  ingestionFailed: 0,
};

const DEFAULT_QUERY = {
  query: "",
  status: "all" as const,
  sort: "newest" as const,
  page: 1,
  pageSize: 10,
};

function makeProjection(
  overrides: Partial<AnalysisHistoryProjection> = {},
): AnalysisHistoryProjection {
  return {
    id: "report-1",
    repositoryOwner: "octocat",
    repositoryName: "hello-world",
    status: "completed",
    stage: "completed",
    errorCode: null,
    errorMessage: null,
    createdAt: new Date("2026-01-01T10:00:00.000Z"),
    updatedAt: new Date("2026-01-01T10:05:00.000Z"),
    startedAt: new Date("2026-01-01T10:01:00.000Z"),
    completedAt: new Date("2026-01-01T10:05:00.000Z"),
    hasResult: true,
    analysisStatus: "completed",
    resultIsObject: true,
    scoreShapeValid: true,
    scoreValueRaw: "91",
    scoreMaxRaw: "100",
    findingsIsArray: true,
    findingCount: 2,
    ...overrides,
  };
}

describe("dashboard history service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryMocks.markStaleReportsFailedForSession.mockResolvedValue(0);
    queryMocks.countAnalysisReportsForSession.mockResolvedValue(0);
    queryMocks.listAnalysisReportsForSession.mockResolvedValue([]);
    queryMocks.getAnalysisHistorySummaryForSession.mockResolvedValue(EMPTY_SUMMARY);
  });

  it("returns empty dashboard data without database access when no session exists", async () => {
    const data = await getDashboardPageData(null);

    expect(data).toEqual({
      hasSession: false,
      summary: EMPTY_SUMMARY,
      recentReports: [],
    });
    expect(queryMocks.markStaleReportsFailedForSession).not.toHaveBeenCalled();
    expect(queryMocks.getAnalysisHistorySummaryForSession).not.toHaveBeenCalled();
    expect(queryMocks.listAnalysisReportsForSession).not.toHaveBeenCalled();
  });

  it("recovers stale session runs before loading the real summary and five recent reports", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-02T12:00:00.000Z"));

    try {
      const summary = {
        totalReports: 8,
        ingestionCompleted: 6,
        analysesCompleted: 5,
        inProgress: 1,
        ingestionFailed: 1,
      };
      queryMocks.getAnalysisHistorySummaryForSession.mockResolvedValue(summary);
      queryMocks.listAnalysisReportsForSession.mockResolvedValue([
        makeProjection({ id: "recent-1" }),
        makeProjection({ id: "recent-2" }),
      ]);

      const data = await getDashboardPageData("session-1");

      expect(queryMocks.markStaleReportsFailedForSession).toHaveBeenCalledWith(
        "session-1",
        new Date("2026-01-02T11:57:00.000Z"),
      );
      expect(queryMocks.getAnalysisHistorySummaryForSession).toHaveBeenCalledWith("session-1");
      expect(queryMocks.listAnalysisReportsForSession).toHaveBeenCalledWith("session-1", {
        query: "",
        status: "all",
        sort: "newest",
        page: 1,
        pageSize: 5,
      });

      const staleOrder = queryMocks.markStaleReportsFailedForSession.mock.invocationCallOrder[0];
      const summaryOrder =
        queryMocks.getAnalysisHistorySummaryForSession.mock.invocationCallOrder[0];
      const listOrder = queryMocks.listAnalysisReportsForSession.mock.invocationCallOrder[0];
      expect(staleOrder).toBeLessThan(summaryOrder ?? Number.POSITIVE_INFINITY);
      expect(staleOrder).toBeLessThan(listOrder ?? Number.POSITIVE_INFINITY);

      expect(data.hasSession).toBe(true);
      expect(data.summary).toEqual(summary);
      expect(data.recentReports.map((report) => report.id)).toEqual(["recent-1", "recent-2"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns an empty normalized history page without database access when no session exists", async () => {
    const data = await getAnalysisHistoryPage(null, {
      query: "repo",
      status: "failed",
      sort: "oldest",
      page: 3,
      pageSize: 25,
    });

    expect(data).toEqual({
      reports: [],
      pagination: {
        page: 1,
        pageSize: 25,
        total: 0,
        totalPages: 1,
        hasPrevious: false,
        hasNext: false,
      },
      filters: {
        query: "repo",
        status: "failed",
        sort: "oldest",
      },
      hasAnyReports: false,
    });
    expect(queryMocks.markStaleReportsFailedForSession).not.toHaveBeenCalled();
    expect(queryMocks.countAnalysisReportsForSession).not.toHaveBeenCalled();
    expect(queryMocks.listAnalysisReportsForSession).not.toHaveBeenCalled();
  });

  it("recovers stale runs before applying filters, counts, and page clamping", async () => {
    queryMocks.countAnalysisReportsForSession.mockResolvedValueOnce(23).mockResolvedValueOnce(40);
    queryMocks.listAnalysisReportsForSession.mockResolvedValue([makeProjection({ id: "page-3" })]);

    const data = await getAnalysisHistoryPage("session-1", {
      query: "owner/repo",
      status: "completed",
      sort: "name",
      page: 9,
      pageSize: 10,
    });

    expect(queryMocks.markStaleReportsFailedForSession).toHaveBeenCalledWith(
      "session-1",
      expect.any(Date),
    );
    expect(queryMocks.countAnalysisReportsForSession).toHaveBeenNthCalledWith(1, "session-1", {
      query: "owner/repo",
      status: "completed",
    });
    expect(queryMocks.countAnalysisReportsForSession).toHaveBeenNthCalledWith(2, "session-1", {
      query: "",
      status: "all",
    });
    expect(queryMocks.listAnalysisReportsForSession).toHaveBeenCalledWith("session-1", {
      query: "owner/repo",
      status: "completed",
      sort: "name",
      page: 3,
      pageSize: 10,
    });

    const staleOrder = queryMocks.markStaleReportsFailedForSession.mock.invocationCallOrder[0];
    const countOrder = queryMocks.countAnalysisReportsForSession.mock.invocationCallOrder[0];
    expect(staleOrder).toBeLessThan(countOrder ?? Number.POSITIVE_INFINITY);

    expect(data).toMatchObject({
      hasAnyReports: true,
      filters: { query: "owner/repo", status: "completed", sort: "name" },
      pagination: {
        page: 3,
        pageSize: 10,
        total: 23,
        totalPages: 3,
        hasPrevious: true,
        hasNext: false,
      },
    });
    expect(data.reports.map((report) => report.id)).toEqual(["page-3"]);
  });

  it("distinguishes a filtered-empty session from a brand-new session", async () => {
    queryMocks.countAnalysisReportsForSession.mockResolvedValueOnce(0).mockResolvedValueOnce(4);

    const filteredEmpty = await getAnalysisHistoryPage("session-1", {
      ...DEFAULT_QUERY,
      query: "missing",
      status: "failed",
    });

    expect(filteredEmpty.hasAnyReports).toBe(true);
    expect(filteredEmpty.reports).toEqual([]);
    expect(filteredEmpty.pagination.total).toBe(0);
    expect(queryMocks.listAnalysisReportsForSession).not.toHaveBeenCalled();

    vi.clearAllMocks();
    queryMocks.markStaleReportsFailedForSession.mockResolvedValue(0);
    queryMocks.countAnalysisReportsForSession.mockResolvedValueOnce(0);

    const fresh = await getAnalysisHistoryPage("session-1", DEFAULT_QUERY);

    expect(fresh.hasAnyReports).toBe(false);
    expect(fresh.reports).toEqual([]);
    expect(queryMocks.countAnalysisReportsForSession).toHaveBeenCalledTimes(1);
    expect(queryMocks.listAnalysisReportsForSession).not.toHaveBeenCalled();
  });

  it("keeps concurrent browser sessions isolated by the verified session id", async () => {
    const rowsBySession = new Map<string, AnalysisHistoryProjection[]>([
      [
        "session-a",
        [
          makeProjection({ id: "a-report-1", repositoryName: "alpha" }),
          makeProjection({ id: "a-report-2", repositoryName: "alpha-two" }),
        ],
      ],
      [
        "session-b",
        [makeProjection({ id: "b-report-1", repositoryOwner: "other", repositoryName: "beta" })],
      ],
    ]);

    queryMocks.countAnalysisReportsForSession.mockImplementation(
      async (sessionId: string) => rowsBySession.get(sessionId)?.length ?? 0,
    );
    queryMocks.listAnalysisReportsForSession.mockImplementation(
      async (sessionId: string, options: { page: number; pageSize: number }) => {
        const rows = rowsBySession.get(sessionId) ?? [];
        const start = (options.page - 1) * options.pageSize;
        return rows.slice(start, start + options.pageSize);
      },
    );

    const [sessionA, sessionB] = await Promise.all([
      getAnalysisHistoryPage("session-a", DEFAULT_QUERY),
      getAnalysisHistoryPage("session-b", DEFAULT_QUERY),
    ]);

    expect(sessionA.reports.map((report) => report.id)).toEqual(["a-report-1", "a-report-2"]);
    expect(sessionB.reports.map((report) => report.id)).toEqual(["b-report-1"]);

    for (const call of queryMocks.countAnalysisReportsForSession.mock.calls) {
      expect(["session-a", "session-b"]).toContain(call[0]);
    }
    for (const call of queryMocks.listAnalysisReportsForSession.mock.calls) {
      expect(["session-a", "session-b"]).toContain(call[0]);
    }
    expect(queryMocks.markStaleReportsFailedForSession.mock.calls.map((call) => call[0])).toEqual(
      expect.arrayContaining(["session-a", "session-b"]),
    );
  });
});
