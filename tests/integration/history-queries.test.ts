import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getDbMock = vi.hoisted(() => vi.fn());

vi.mock("@/server/db/client", () => ({
  getDb: getDbMock,
}));

import {
  consumeRateLimitWindow,
  countAnalysisReportsForSession,
  deleteExpiredRateLimitWindows,
  getAnalysisHistorySummaryForSession,
  listAnalysisReportsForSession,
  markStaleReportsFailedForSession,
} from "@/server/db/queries";

type RecorderCall = {
  method: string;
  args: unknown[];
};

function createDbChain(result: unknown) {
  const calls: RecorderCall[] = [];
  const chain: Record<string, unknown> = {};

  for (const method of [
    "select",
    "from",
    "where",
    "orderBy",
    "limit",
    "offset",
    "update",
    "set",
    "insert",
    "values",
    "onConflictDoUpdate",
    "delete",
    "returning",
  ]) {
    chain[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return chain;
    };
  }

  chain.then = (onFulfilled?: unknown, onRejected?: unknown) =>
    Promise.resolve(result).then(
      onFulfilled as ((value: unknown) => unknown) | undefined,
      onRejected as ((reason: unknown) => unknown) | undefined,
    );

  return { chain, calls };
}

function getCall(calls: RecorderCall[], method: string): RecorderCall {
  const call = calls.find((entry) => entry.method === method);
  if (!call) throw new Error(`Expected database call: ${method}`);
  return call;
}

function compileSql(dialect: PgDialect, value: unknown) {
  return dialect.sqlToQuery(value as SQL);
}

const dialect = new PgDialect();

describe("analysis history database queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists lightweight session-scoped rows with escaped search, status filter, sorting, and offset pagination", async () => {
    const { chain, calls } = createDbChain([{ id: "row-1" }]);
    getDbMock.mockReturnValueOnce(chain);

    const rows = await listAnalysisReportsForSession("session-secret", {
      query: "100%_done!",
      status: "failed",
      sort: "name",
      page: 2,
      pageSize: 10,
    });

    expect(rows).toEqual([{ id: "row-1" }]);

    const selection = getCall(calls, "select").args[0] as Record<string, unknown>;
    expect(Object.keys(selection)).not.toContain("result");
    expect(Object.keys(selection)).not.toContain("aiInsights");
    expect(Object.keys(selection)).not.toContain("snapshot");
    expect(Object.keys(selection)).toEqual([
      "id",
      "repositoryOwner",
      "repositoryName",
      "status",
      "stage",
      "errorCode",
      "errorMessage",
      "createdAt",
      "updatedAt",
      "startedAt",
      "completedAt",
      "hasResult",
      "analysisStatus",
      "resultIsObject",
      "scoreShapeValid",
      "scoreValueRaw",
      "scoreMaxRaw",
      "findingsIsArray",
      "findingCount",
    ]);

    const scoreProjection = compileSql(dialect, selection.scoreValueRaw);
    expect(scoreProjection.sql).toContain("-> 'score' ->> 'value'");
    expect(scoreProjection.sql).not.toContain("source_files");
    expect(scoreProjection.sql).not.toContain("ai_insights");

    const where = compileSql(dialect, getCall(calls, "where").args[0]);
    expect(where.sql).toContain('"analysis_reports"."session_id" = $1');
    expect(where.params[0]).toBe("session-secret");
    expect(where.sql).toContain("ilike $3");
    expect(where.params[2]).toBe("%100!%!_done!!%");
    expect(where.sql).toContain("escape '!'");
    expect(where.params).toContain("failed");
    expect(where.sql).not.toContain("source_files");

    const orderByArgs = getCall(calls, "orderBy").args;
    const orderSql = orderByArgs
      .map((expression) => compileSql(dialect, expression).sql)
      .join(" | ");
    expect(orderSql).toContain("lower(");
    expect(orderSql).toContain("created_at");
    expect(orderSql).toContain("desc");

    expect(getCall(calls, "limit").args[0]).toBe(10);
    expect(getCall(calls, "offset").args[0]).toBe(10);
  });

  it("uses deterministic sort modes and omits optional filters when defaults are selected", async () => {
    const sortCases = [
      { sort: "newest" as const, expected: ["created_at", "id"], direction: "desc" },
      { sort: "oldest" as const, expected: ["created_at", "id"], direction: "asc" },
      { sort: "updated" as const, expected: ["updated_at", "created_at", "id"], direction: "desc" },
    ];

    for (const sortCase of sortCases) {
      const { chain, calls } = createDbChain([]);
      getDbMock.mockReturnValueOnce(chain);

      await listAnalysisReportsForSession("session-1", {
        query: "   ",
        status: "all",
        sort: sortCase.sort,
        page: 1,
        pageSize: 25,
      });

      const where = compileSql(dialect, getCall(calls, "where").args[0]);
      expect(where.sql).not.toContain("ilike");
      expect(where.sql).not.toContain('"status" =');
      expect(where.params).toEqual(["session-1"]);

      const orderByArgs = getCall(calls, "orderBy").args;
      const compiledOrder = orderByArgs.map((expression) => compileSql(dialect, expression).sql);
      expect(compiledOrder.join(" | ")).toContain(sortCase.direction);
      for (const column of sortCase.expected) {
        expect(compiledOrder.join(" | ")).toContain(column);
      }
      expect(getCall(calls, "limit").args[0]).toBe(25);
      expect(getCall(calls, "offset").args[0]).toBe(0);
    }
  });

  it("counts filtered rows only within the supplied session", async () => {
    const { chain, calls } = createDbChain([{ total: 12 }]);
    getDbMock.mockReturnValueOnce(chain);

    const total = await countAnalysisReportsForSession("session-1", {
      query: "Repo",
      status: "completed",
    });

    expect(total).toBe(12);
    expect(getCall(calls, "select").args[0]).toEqual({ total: expect.anything() });
    const where = compileSql(dialect, getCall(calls, "where").args[0]);
    expect(where.sql).toContain('"analysis_reports"."session_id" = $1');
    expect(where.params).toEqual(["session-1", "completed", "%Repo%"]);
  });

  it("aggregates real dashboard summary counts within the session", async () => {
    const summary = {
      totalReports: 8,
      ingestionCompleted: 6,
      analysesCompleted: 5,
      inProgress: 1,
      ingestionFailed: 1,
    };
    const { chain, calls } = createDbChain([summary]);
    getDbMock.mockReturnValueOnce(chain);

    await expect(getAnalysisHistorySummaryForSession("session-1")).resolves.toEqual(summary);

    const selection = getCall(calls, "select").args[0] as Record<string, unknown>;
    expect(compileSql(dialect, selection.totalReports).sql).toContain("count(*)");
    expect(compileSql(dialect, selection.ingestionCompleted).sql).toContain("count(*) filter");
    expect(compileSql(dialect, selection.analysesCompleted).sql).toContain(
      "->> 'status' = 'completed'",
    );
    expect(compileSql(dialect, selection.inProgress).sql).toContain("in ('queued', 'processing')");
    expect(compileSql(dialect, selection.ingestionFailed).sql).toContain(
      '"analysis_reports"."status" = \'failed\'',
    );

    const where = compileSql(dialect, getCall(calls, "where").args[0]);
    expect(where.sql).toContain('"analysis_reports"."session_id" = $1');
    expect(where.params).toEqual(["session-1"]);
  });

  it("conditionally fails only stale active rows for the supplied session", async () => {
    const cutoff = new Date("2026-01-02T11:57:00.000Z");
    const { chain, calls } = createDbChain([{ id: "stale-1" }, { id: "stale-2" }]);
    getDbMock.mockReturnValueOnce(chain);

    const count = await markStaleReportsFailedForSession("session-1", cutoff);

    expect(count).toBe(2);

    const patch = getCall(calls, "set").args[0] as Record<string, unknown>;
    expect(patch).toMatchObject({
      status: "failed",
      errorCode: "INGESTION_STALE",
      errorMessage: "The analysis was interrupted before it finished. Please try again.",
    });
    expect(patch.completedAt).toBeInstanceOf(Date);
    expect(patch.updatedAt).toBeInstanceOf(Date);

    const where = compileSql(dialect, getCall(calls, "where").args[0]);
    expect(where.sql).toContain('"analysis_reports"."session_id" = $1');
    expect(where.sql).toContain('"analysis_reports"."status" in');
    expect(where.sql).toContain('"analysis_reports"."updated_at" <');
    expect(where.params).toEqual(["session-1", "queued", "processing", cutoff.toISOString()]);
  });

  it("atomically inserts or increments a fixed-window rate limit row", async () => {
    const windowStart = new Date("2026-01-01T10:00:00.000Z");
    const expiresAt = new Date("2026-01-01T10:01:00.000Z");
    const { chain, calls } = createDbChain([{ requestCount: 1 }]);
    getDbMock.mockReturnValueOnce(chain);

    const count = await consumeRateLimitWindow({
      scope: "api.analyses.create",
      keyHash: "hashed-key",
      windowStart,
      expiresAt,
    });

    expect(count).toBe(1);
    expect(getCall(calls, "values").args[0]).toMatchObject({
      scope: "api.analyses.create",
      keyHash: "hashed-key",
      windowStart,
      requestCount: 1,
      expiresAt,
    });

    const conflict = getCall(calls, "onConflictDoUpdate").args[0] as {
      target: unknown[];
      set: { requestCount: unknown };
    };
    expect(conflict.target).toHaveLength(3);
    const increment = compileSql(dialect, conflict.set.requestCount);
    expect(increment.sql).toContain('"rate_limit_windows"."request_count"');
    expect(increment.sql).toContain("+ 1");
  });

  it("removes only expired rate limit windows", async () => {
    const now = new Date("2026-01-01T10:02:00.000Z");
    const { chain, calls } = createDbChain([{ scope: "api.analyses.create" }]);
    getDbMock.mockReturnValueOnce(chain);

    const deleted = await deleteExpiredRateLimitWindows(now);

    expect(deleted).toBe(1);
    const where = compileSql(dialect, getCall(calls, "where").args[0]);
    expect(where.sql).toContain('"rate_limit_windows"."expires_at" <');
    expect(where.params).toEqual([now.toISOString()]);
  });
});
