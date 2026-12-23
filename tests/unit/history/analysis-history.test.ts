import { describe, expect, it } from "vitest";

import {
  ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
  ANALYSIS_HISTORY_INGESTION_STATUS_LABELS,
  ANALYSIS_HISTORY_MAX_PAGE_SIZE,
  ANALYSIS_HISTORY_MAX_QUERY_LENGTH,
  buildAnalysisHistoryHref,
  buildAnalysisHistoryPageHref,
  buildAnalysisHistoryPagination,
  clampAnalysisHistoryPage,
  escapeLikePattern,
  getAnalysisHistoryTotalPages,
  hasActiveHistoryControls,
  hasActiveHistoryFilters,
  mapAnalysisHistoryProjection,
  parseAnalysisHistoryParams,
  searchParamsToRecord,
} from "@/lib/analysis-history";
import type { AnalysisHistoryProjection } from "@/types/history";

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
    scoreValueRaw: "82",
    scoreMaxRaw: "100",
    findingsIsArray: true,
    findingCount: 4,
    ...overrides,
  };
}

describe("analysis history query parsing", () => {
  it("applies safe defaults for an empty query", () => {
    expect(parseAnalysisHistoryParams({})).toEqual({
      ok: true,
      query: {
        query: "",
        status: "all",
        sort: "newest",
        page: 1,
        pageSize: ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
      },
    });
  });

  it("trims and normalizes valid query parameters", () => {
    expect(
      parseAnalysisHistoryParams({
        q: "  owner/repo  ",
        status: " COMPLETED ",
        sort: " Name ",
        page: " 3 ",
        limit: "25",
      }),
    ).toEqual({
      ok: true,
      query: {
        query: "owner/repo",
        status: "completed",
        sort: "name",
        page: 3,
        pageSize: 25,
      },
    });
  });

  it("accepts boundary values for search length, page, and page size", () => {
    const maxQuery = "a".repeat(ANALYSIS_HISTORY_MAX_QUERY_LENGTH);
    const parsed = parseAnalysisHistoryParams({
      q: maxQuery,
      page: "100000",
      limit: String(ANALYSIS_HISTORY_MAX_PAGE_SIZE),
    });

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.query.query).toBe(maxQuery);
      expect(parsed.query.page).toBe(100000);
      expect(parsed.query.pageSize).toBe(50);
    }
  });

  it.each([
    [{ q: "a".repeat(ANALYSIS_HISTORY_MAX_QUERY_LENGTH + 1) }, "q"],
    [{ q: ["one", "two"] }, "q"],
    [{ status: "unknown" }, "status"],
    [{ status: ["all", "failed"] }, "status"],
    [{ sort: "popular" }, "sort"],
    [{ sort: ["newest"] }, "sort"],
    [{ page: "0" }, "page"],
    [{ page: "-1" }, "page"],
    [{ page: "1.5" }, "page"],
    [{ page: "not-a-number" }, "page"],
    [{ page: "100001" }, "page"],
    [{ page: ["1", "2"] }, "page"],
    [{ limit: "0" }, "limit"],
    [{ limit: "51" }, "limit"],
    [{ limit: "ten" }, "limit"],
    [{ limit: ["10"] }, "limit"],
  ])("rejects invalid query input %j", (input, field) => {
    const parsed = parseAnalysisHistoryParams(input);

    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.field).toBe(field);
      expect(parsed.message.length).toBeGreaterThan(0);
    }
  });

  it("treats empty optional values as defaults", () => {
    expect(
      parseAnalysisHistoryParams({ q: "", status: "", sort: "", page: "", limit: "" }),
    ).toEqual({
      ok: true,
      query: {
        query: "",
        status: "all",
        sort: "newest",
        page: 1,
        pageSize: ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
      },
    });
  });

  it("converts URLSearchParams without losing duplicate keys", () => {
    const record = searchParamsToRecord(new URLSearchParams("q=one&q=two&status=completed&empty="));

    expect(record).toEqual({
      q: ["one", "two"],
      status: "completed",
      empty: "",
    });
  });
});

describe("analysis history URLs", () => {
  it("omits default values and builds the canonical history path", () => {
    expect(buildAnalysisHistoryHref({})).toBe("/dashboard/history");
    expect(
      buildAnalysisHistoryHref({
        query: "  my repo ",
        status: "all",
        sort: "newest",
        page: 1,
        limit: ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
      }),
    ).toBe("/dashboard/history?q=my+repo");
  });

  it("preserves filters, sort, page, and non-default limit", () => {
    expect(
      buildAnalysisHistoryPageHref(
        {
          query: "owner/repo",
          status: "failed",
          sort: "updated",
          page: 1,
          pageSize: 25,
        },
        2,
      ),
    ).toBe("/dashboard/history?q=owner%2Frepo&status=failed&sort=updated&page=2&limit=25");
  });

  it("round-trips generated links through the parser", () => {
    const href = buildAnalysisHistoryPageHref(
      {
        query: "100% done_now",
        status: "processing",
        sort: "oldest",
        page: 4,
        pageSize: 20,
      },
      4,
    );
    const search = new URL(href, "http://localhost").searchParams;

    expect(parseAnalysisHistoryParams(searchParamsToRecord(search))).toEqual({
      ok: true,
      query: {
        query: "100% done_now",
        status: "processing",
        sort: "oldest",
        page: 4,
        pageSize: 20,
      },
    });
  });

  it("detects active filters and controls", () => {
    expect(hasActiveHistoryFilters({ query: "  ", status: "all" })).toBe(false);
    expect(hasActiveHistoryFilters({ query: "repo", status: "all" })).toBe(true);
    expect(hasActiveHistoryFilters({ query: "", status: "failed" })).toBe(true);
    expect(hasActiveHistoryControls({ query: "", status: "all", sort: "newest" })).toBe(false);
    expect(hasActiveHistoryControls({ query: "", status: "all", sort: "name" })).toBe(true);
  });
});

describe("analysis history search and pagination helpers", () => {
  it("escapes LIKE wildcard and escape characters", () => {
    expect(escapeLikePattern("100%_done!now")).toBe("100!%!_done!!now");
    expect(escapeLikePattern("plain-repo")).toBe("plain-repo");
  });

  it("calculates and clamps pages safely", () => {
    expect(getAnalysisHistoryTotalPages(0, 10)).toBe(1);
    expect(getAnalysisHistoryTotalPages(1, 10)).toBe(1);
    expect(getAnalysisHistoryTotalPages(10, 10)).toBe(1);
    expect(getAnalysisHistoryTotalPages(11, 10)).toBe(2);
    expect(getAnalysisHistoryTotalPages(23, 10)).toBe(3);

    expect(clampAnalysisHistoryPage(9, 23, 10)).toBe(3);
    expect(clampAnalysisHistoryPage(0, 23, 10)).toBe(1);
    expect(clampAnalysisHistoryPage(Number.NaN, 23, 10)).toBe(1);

    expect(buildAnalysisHistoryPagination(2, 10, 23)).toEqual({
      page: 2,
      pageSize: 10,
      total: 23,
      totalPages: 3,
      hasPrevious: true,
      hasNext: true,
    });
    expect(buildAnalysisHistoryPagination(9, 10, 23)).toEqual({
      page: 3,
      pageSize: 10,
      total: 23,
      totalPages: 3,
      hasPrevious: true,
      hasNext: false,
    });
    expect(buildAnalysisHistoryPagination(1, 10, 0)).toEqual({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 1,
      hasPrevious: false,
      hasNext: false,
    });
  });
});

describe("analysis history projection mapping", () => {
  it("maps a completed analysis with real stored score and findings count", () => {
    const item = mapAnalysisHistoryProjection(
      makeProjection({
        scoreValueRaw: "82.5",
        scoreMaxRaw: "100",
        findingCount: 7,
      }),
    );

    expect(item).toMatchObject({
      id: "report-1",
      repositoryOwner: "octocat",
      repositoryName: "hello-world",
      fullName: "octocat/hello-world",
      status: "completed",
      stage: "completed",
      error: null,
      analysis: {
        status: "completed",
        scoreValue: 82.5,
        scoreMax: 100,
        findingCount: 7,
      },
      createdAt: "2026-01-01T10:00:00.000Z",
      updatedAt: "2026-01-01T10:05:00.000Z",
      startedAt: "2026-01-01T10:01:00.000Z",
      completedAt: "2026-01-01T10:05:00.000Z",
    });
  });

  it("keeps a valid not-scored completed analysis explicit", () => {
    const item = mapAnalysisHistoryProjection(
      makeProjection({ scoreValueRaw: null, scoreMaxRaw: "100", findingCount: 0 }),
    );

    expect(item.analysis).toEqual({
      status: "completed",
      scoreValue: null,
      scoreMax: 100,
      findingCount: 0,
    });
  });

  it("maps missing, failed, and malformed results without inventing metrics", () => {
    expect(
      mapAnalysisHistoryProjection(
        makeProjection({
          status: "processing",
          stage: "fetching_repository",
          hasResult: false,
          analysisStatus: null,
          resultIsObject: false,
          scoreShapeValid: false,
          scoreValueRaw: null,
          scoreMaxRaw: null,
          findingsIsArray: false,
          findingCount: null,
        }),
      ).analysis,
    ).toEqual({ status: "not_run", scoreValue: null, scoreMax: null, findingCount: null });

    expect(
      mapAnalysisHistoryProjection(
        makeProjection({
          analysisStatus: "failed",
          resultIsObject: true,
          scoreShapeValid: false,
          scoreValueRaw: null,
          scoreMaxRaw: null,
          findingsIsArray: false,
          findingCount: null,
        }),
      ).analysis,
    ).toEqual({ status: "failed", scoreValue: null, scoreMax: null, findingCount: null });

    expect(
      mapAnalysisHistoryProjection(
        makeProjection({
          analysisStatus: "legacy",
          scoreShapeValid: false,
          findingsIsArray: false,
        }),
      ).analysis,
    ).toEqual({ status: "unknown", scoreValue: null, scoreMax: null, findingCount: null });

    expect(
      mapAnalysisHistoryProjection(
        makeProjection({ scoreShapeValid: false, findingsIsArray: false }),
      ).analysis,
    ).toEqual({ status: "unknown", scoreValue: null, scoreMax: null, findingCount: null });

    expect(
      mapAnalysisHistoryProjection(makeProjection({ scoreValueRaw: "not-a-number" })).analysis,
    ).toEqual({ status: "unknown", scoreValue: null, scoreMax: null, findingCount: null });

    expect(mapAnalysisHistoryProjection(makeProjection({ scoreValueRaw: "101" })).analysis).toEqual(
      { status: "unknown", scoreValue: null, scoreMax: null, findingCount: null },
    );

    expect(mapAnalysisHistoryProjection(makeProjection({ scoreMaxRaw: "0" })).analysis).toEqual({
      status: "unknown",
      scoreValue: null,
      scoreMax: null,
      findingCount: null,
    });

    expect(mapAnalysisHistoryProjection(makeProjection({ findingCount: null })).analysis).toEqual({
      status: "unknown",
      scoreValue: null,
      scoreMax: null,
      findingCount: null,
    });
  });

  it("maps safe error information and retryability", () => {
    const rateLimited = mapAnalysisHistoryProjection(
      makeProjection({
        status: "failed",
        stage: "fetching_repository",
        hasResult: false,
        analysisStatus: null,
        resultIsObject: false,
        scoreShapeValid: false,
        scoreValueRaw: null,
        scoreMaxRaw: null,
        findingsIsArray: false,
        findingCount: null,
        errorCode: "GITHUB_RATE_LIMITED",
        errorMessage: null,
        completedAt: null,
      }),
    );

    expect(rateLimited.error).toEqual({
      code: "GITHUB_RATE_LIMITED",
      message: "The analysis failed. Please try again.",
      retryable: true,
    });
    expect(rateLimited.analysis.status).toBe("not_run");

    const validationFailure = mapAnalysisHistoryProjection(
      makeProjection({
        errorCode: "REPOSITORY_LIMIT_EXCEEDED",
        errorMessage: "   ",
      }),
    );
    expect(validationFailure.error?.retryable).toBe(false);
    expect(validationFailure.error?.message).toBe("The analysis failed. Please try again.");
  });

  it("exposes user-facing labels for each status", () => {
    expect(ANALYSIS_HISTORY_INGESTION_STATUS_LABELS).toEqual({
      queued: "Ingestion queued",
      processing: "Ingesting repository",
      completed: "Repository ingested",
      failed: "Ingestion failed",
    });
  });
});
