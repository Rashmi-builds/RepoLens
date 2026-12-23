import { isRetryableAnalysisErrorCode } from "@/lib/analysis-status";
import type { AnalysisStatus } from "@/types/analysis";
import type {
  AnalysisHistoryAnalysisSummary,
  AnalysisHistoryItemDto,
  AnalysisHistoryPagination,
  AnalysisHistoryProjection,
  AnalysisHistoryQuery,
  AnalysisHistorySort,
  AnalysisHistoryStatusFilter,
} from "@/types/history";
import { ANALYSIS_HISTORY_SORTS, ANALYSIS_HISTORY_STATUS_FILTERS } from "@/types/history";

export { ANALYSIS_HISTORY_SORTS, ANALYSIS_HISTORY_STATUS_FILTERS } from "@/types/history";

export const ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE = 10;
export const ANALYSIS_HISTORY_MAX_PAGE_SIZE = 50;
export const ANALYSIS_HISTORY_MAX_PAGE = 100_000;
export const ANALYSIS_HISTORY_MAX_QUERY_LENGTH = 100;
export const ANALYSIS_HISTORY_LIKE_ESCAPE = "!";

export const ANALYSIS_HISTORY_STATUS_LABELS: Record<AnalysisHistoryStatusFilter, string> = {
  all: "All statuses",
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
};

export const ANALYSIS_HISTORY_INGESTION_STATUS_LABELS: Record<AnalysisStatus, string> = {
  queued: "Ingestion queued",
  processing: "Ingesting repository",
  completed: "Repository ingested",
  failed: "Ingestion failed",
};

export const ANALYSIS_HISTORY_ANALYSIS_STATUS_LABELS: Record<
  AnalysisHistoryAnalysisSummary["status"],
  string
> = {
  completed: "Analysis completed",
  failed: "Analysis failed",
  not_run: "Analysis not run",
  unknown: "Analysis result unreadable",
};

export const ANALYSIS_HISTORY_SORT_LABELS: Record<AnalysisHistorySort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  updated: "Recently updated",
  name: "Repository A–Z",
};

export type AnalysisHistoryParamsInput = Record<string, string | string[] | undefined>;

export type AnalysisHistoryParamsResult =
  | { ok: true; query: AnalysisHistoryQuery }
  | {
      ok: false;
      field: "q" | "status" | "sort" | "page" | "limit";
      message: string;
    };

export type AnalysisHistoryFilters = {
  query: string;
  status: AnalysisHistoryStatusFilter;
};

export type AnalysisHistoryHrefParams = {
  query?: string;
  status?: AnalysisHistoryStatusFilter;
  sort?: AnalysisHistorySort;
  page?: number;
  limit?: number;
};

function isStatusFilter(value: string): value is AnalysisHistoryStatusFilter {
  return (ANALYSIS_HISTORY_STATUS_FILTERS as readonly string[]).includes(value);
}

function isSort(value: string): value is AnalysisHistorySort {
  return (ANALYSIS_HISTORY_SORTS as readonly string[]).includes(value);
}

function readSingleParam(
  input: AnalysisHistoryParamsInput,
  key: string,
): { valid: true; value: string | undefined } | { valid: false } {
  const raw = input[key];
  if (raw === undefined) return { valid: true, value: undefined };
  if (typeof raw === "string") return { valid: true, value: raw };
  return { valid: false };
}

function parsePositiveInteger(
  raw: string | undefined,
  fallback: number,
  max: number,
): number | null {
  if (raw === undefined || raw.trim() === "") return fallback;

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;

  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) return null;

  return value;
}

export function searchParamsToRecord(searchParams: URLSearchParams): AnalysisHistoryParamsInput {
  const record: Record<string, string | string[]> = {};

  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    record[key] = values.length === 1 ? (values[0] ?? "") : values;
  }

  return record;
}

export function parseAnalysisHistoryParams(
  input: AnalysisHistoryParamsInput,
): AnalysisHistoryParamsResult {
  const rawQuery = readSingleParam(input, "q");
  if (!rawQuery.valid) {
    return { ok: false, field: "q", message: "Enter only one repository search term." };
  }

  const query = (rawQuery.value ?? "").trim();
  if (query.length > ANALYSIS_HISTORY_MAX_QUERY_LENGTH) {
    return {
      ok: false,
      field: "q",
      message: `Search must be ${ANALYSIS_HISTORY_MAX_QUERY_LENGTH} characters or fewer.`,
    };
  }

  const rawStatus = readSingleParam(input, "status");
  if (!rawStatus.valid) {
    return { ok: false, field: "status", message: "Choose only one ingestion status." };
  }

  let status: AnalysisHistoryStatusFilter = "all";
  const statusValue = (rawStatus.value ?? "").trim().toLowerCase();
  if (statusValue !== "") {
    if (!isStatusFilter(statusValue)) {
      return {
        ok: false,
        field: "status",
        message: "Status must be one of: all, queued, processing, completed, or failed.",
      };
    }
    status = statusValue;
  }

  const rawSort = readSingleParam(input, "sort");
  if (!rawSort.valid) {
    return { ok: false, field: "sort", message: "Choose only one sort order." };
  }

  let sort: AnalysisHistorySort = "newest";
  const sortValue = (rawSort.value ?? "").trim().toLowerCase();
  if (sortValue !== "") {
    if (!isSort(sortValue)) {
      return {
        ok: false,
        field: "sort",
        message: "Sort must be one of: newest, oldest, updated, or name.",
      };
    }
    sort = sortValue;
  }

  const rawPage = readSingleParam(input, "page");
  if (!rawPage.valid) {
    return { ok: false, field: "page", message: "Choose only one page number." };
  }

  const page = parsePositiveInteger(rawPage.value, 1, ANALYSIS_HISTORY_MAX_PAGE);
  if (page === null) {
    return {
      ok: false,
      field: "page",
      message: `Page must be a whole number between 1 and ${ANALYSIS_HISTORY_MAX_PAGE.toLocaleString("en-US")}.`,
    };
  }

  const rawLimit = readSingleParam(input, "limit");
  if (!rawLimit.valid) {
    return { ok: false, field: "limit", message: "Choose only one page size." };
  }

  const pageSize = parsePositiveInteger(
    rawLimit.value,
    ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
    ANALYSIS_HISTORY_MAX_PAGE_SIZE,
  );
  if (pageSize === null) {
    return {
      ok: false,
      field: "limit",
      message: `Page size must be a whole number between 1 and ${ANALYSIS_HISTORY_MAX_PAGE_SIZE}.`,
    };
  }

  return { ok: true, query: { query, status, sort, page, pageSize } };
}

export function buildAnalysisHistoryHref(params: AnalysisHistoryHrefParams): string {
  const search = new URLSearchParams();
  const query = params.query?.trim();

  if (query) search.set("q", query);
  if (params.status && params.status !== "all") search.set("status", params.status);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);

  if (params.page !== undefined && Number.isInteger(params.page) && params.page > 1) {
    search.set("page", String(params.page));
  }

  if (params.limit !== undefined && params.limit !== ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE) {
    search.set("limit", String(params.limit));
  }

  const queryString = search.toString();
  return queryString ? `/dashboard/history?${queryString}` : "/dashboard/history";
}

export function buildAnalysisHistoryPageHref(query: AnalysisHistoryQuery, page: number): string {
  return buildAnalysisHistoryHref({
    query: query.query,
    status: query.status,
    sort: query.sort,
    page,
    limit: query.pageSize,
  });
}

export function hasActiveHistoryFilters(filters: AnalysisHistoryFilters): boolean {
  return filters.query.trim().length > 0 || filters.status !== "all";
}

export function hasActiveHistoryControls(
  filters: AnalysisHistoryFilters & { sort: AnalysisHistorySort },
): boolean {
  return hasActiveHistoryFilters(filters) || filters.sort !== "newest";
}

export function escapeLikePattern(value: string): string {
  return value.replace(
    new RegExp(`[${ANALYSIS_HISTORY_LIKE_ESCAPE}%_]`, "g"),
    (character) => `${ANALYSIS_HISTORY_LIKE_ESCAPE}${character}`,
  );
}

function toNonNegativeInteger(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

export function getAnalysisHistoryTotalPages(total: number, pageSize: number): number {
  const safeTotal = toNonNegativeInteger(total);
  const safePageSize = toNonNegativeInteger(pageSize);
  if (safeTotal === 0 || safePageSize === 0) return 1;
  return Math.ceil(safeTotal / safePageSize);
}

export function clampAnalysisHistoryPage(page: number, total: number, pageSize: number): number {
  const safePage = Number.isFinite(page) ? Math.max(1, Math.trunc(page)) : 1;
  return Math.min(safePage, getAnalysisHistoryTotalPages(total, pageSize));
}

export function buildAnalysisHistoryPagination(
  page: number,
  pageSize: number,
  total: number,
): AnalysisHistoryPagination {
  const safePageSize = Math.max(
    1,
    Number.isFinite(pageSize) ? Math.trunc(pageSize) : ANALYSIS_HISTORY_DEFAULT_PAGE_SIZE,
  );
  const safeTotal = toNonNegativeInteger(total);
  const totalPages = getAnalysisHistoryTotalPages(safeTotal, safePageSize);
  const safePage = clampAnalysisHistoryPage(page, safeTotal, safePageSize);

  return {
    page: safePage,
    pageSize: safePageSize,
    total: safeTotal,
    totalPages,
    hasPrevious: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

function parseStoredScoreNumber(value: string | null): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapAnalysisSummary(row: AnalysisHistoryProjection): AnalysisHistoryAnalysisSummary {
  const empty: AnalysisHistoryAnalysisSummary = {
    status: "unknown",
    scoreValue: null,
    scoreMax: null,
    findingCount: null,
  };

  if (!row.hasResult) {
    return { ...empty, status: "not_run" };
  }

  if (!row.resultIsObject) return empty;

  if (row.analysisStatus === "failed") {
    return { ...empty, status: "failed" };
  }

  if (row.analysisStatus !== "completed") return empty;

  if (!row.scoreShapeValid || !row.findingsIsArray) return empty;

  const scoreMax = parseStoredScoreNumber(row.scoreMaxRaw);
  if (scoreMax === null || scoreMax <= 0) return empty;

  const scoreValue = row.scoreValueRaw === null ? null : parseStoredScoreNumber(row.scoreValueRaw);
  if (
    row.scoreValueRaw !== null &&
    (scoreValue === null || scoreValue < 0 || scoreValue > scoreMax)
  ) {
    return empty;
  }

  const findingCount = row.findingCount;
  if (typeof findingCount !== "number" || !Number.isInteger(findingCount) || findingCount < 0) {
    return empty;
  }

  return {
    status: "completed",
    scoreValue,
    scoreMax,
    findingCount,
  };
}

export function mapAnalysisHistoryProjection(
  row: AnalysisHistoryProjection,
): AnalysisHistoryItemDto {
  const error = row.errorCode
    ? {
        code: row.errorCode,
        message:
          row.errorMessage && row.errorMessage.trim().length > 0
            ? row.errorMessage
            : "The analysis failed. Please try again.",
        retryable: isRetryableAnalysisErrorCode(row.errorCode),
      }
    : null;

  return {
    id: row.id,
    repositoryOwner: row.repositoryOwner,
    repositoryName: row.repositoryName,
    fullName: `${row.repositoryOwner}/${row.repositoryName}`,
    status: row.status,
    stage: row.stage,
    error,
    analysis: mapAnalysisSummary(row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
