import "server-only";

import { io } from "next/cache";

import {
  countAnalysisReportsForSession,
  getAnalysisHistorySummaryForSession,
  listAnalysisReportsForSession,
  markStaleReportsFailedForSession,
} from "@/server/db/queries";
import { STALE_AFTER_MS } from "@/server/services/ingestion";
import {
  buildAnalysisHistoryPagination,
  hasActiveHistoryFilters,
  mapAnalysisHistoryProjection,
} from "@/lib/analysis-history";
import type {
  AnalysisHistoryPageDto,
  AnalysisHistoryQuery,
  DashboardPageData,
  DashboardSummaryDto,
} from "@/types/history";

const DASHBOARD_RECENT_REPORT_LIMIT = 5;

const EMPTY_SUMMARY: DashboardSummaryDto = {
  totalReports: 0,
  ingestionCompleted: 0,
  analysesCompleted: 0,
  inProgress: 0,
  ingestionFailed: 0,
};

async function recoverStaleReportsForSession(sessionId: string): Promise<void> {
  await io();
  await markStaleReportsFailedForSession(sessionId, new Date(Date.now() - STALE_AFTER_MS));
}

export async function getDashboardPageData(sessionId: string | null): Promise<DashboardPageData> {
  if (!sessionId) {
    return {
      hasSession: false,
      summary: { ...EMPTY_SUMMARY },
      recentReports: [],
    };
  }

  await recoverStaleReportsForSession(sessionId);

  const [summary, recentRows] = await Promise.all([
    getAnalysisHistorySummaryForSession(sessionId),
    listAnalysisReportsForSession(sessionId, {
      query: "",
      status: "all",
      sort: "newest",
      page: 1,
      pageSize: DASHBOARD_RECENT_REPORT_LIMIT,
    }),
  ]);

  return {
    hasSession: true,
    summary,
    recentReports: recentRows.map(mapAnalysisHistoryProjection),
  };
}

export async function getAnalysisHistoryPage(
  sessionId: string | null,
  query: AnalysisHistoryQuery,
): Promise<AnalysisHistoryPageDto> {
  const filters = {
    query: query.query,
    status: query.status,
    sort: query.sort,
  };

  if (!sessionId) {
    return {
      reports: [],
      pagination: buildAnalysisHistoryPagination(query.page, query.pageSize, 0),
      filters,
      hasAnyReports: false,
    };
  }

  await recoverStaleReportsForSession(sessionId);

  const filtersActive = hasActiveHistoryFilters({
    query: query.query,
    status: query.status,
  });
  const [filteredTotal, unfilteredTotal] = await Promise.all([
    countAnalysisReportsForSession(sessionId, {
      query: query.query,
      status: query.status,
    }),
    filtersActive
      ? countAnalysisReportsForSession(sessionId, { query: "", status: "all" })
      : Promise.resolve(null),
  ]);

  const hasAnyReports = filtersActive ? (unfilteredTotal ?? 0) > 0 : filteredTotal > 0;
  const pagination = buildAnalysisHistoryPagination(query.page, query.pageSize, filteredTotal);

  const rows =
    filteredTotal > 0
      ? await listAnalysisReportsForSession(sessionId, {
          query: query.query,
          status: query.status,
          sort: query.sort,
          page: pagination.page,
          pageSize: query.pageSize,
        })
      : [];

  return {
    reports: rows.map(mapAnalysisHistoryProjection),
    pagination,
    filters,
    hasAnyReports,
  };
}
