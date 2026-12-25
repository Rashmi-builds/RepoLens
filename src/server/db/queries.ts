import "server-only";

import { and, asc, count, desc, eq, inArray, lt, sql, type SQL } from "drizzle-orm";

import { escapeLikePattern } from "@/lib/analysis-history";
import type {
  AnalysisReportRow,
  AnalysisReportInsert,
  RepositoryRow,
  RepositorySnapshotInsert,
} from "@/server/db/schema";
import type { SnapshotSourceFile, SnapshotTreeEntry } from "@/types/analysis";
import type {
  AnalysisHistoryProjection,
  AnalysisHistoryQuery,
  AnalysisHistorySort,
  DashboardSummaryDto,
} from "@/types/history";
import {
  analysisReports,
  rateLimitWindows,
  repositories,
  repositorySnapshots,
} from "@/server/db/schema";

import { getDb } from "./client";

export type UpsertRepositoryValues = {
  githubId: number;
  owner: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  description: string | null;
  defaultBranch: string;
  primaryLanguage: string | null;
  license: string | null;
  topics: string[];
  stars: number;
  forks: number;
  isArchived: boolean;
  isFork: boolean;
  pushedAt: Date | null;
  githubCreatedAt: Date | null;
};

export type SnapshotSummaryRow = {
  id: string;
  commitSha: string;
  fileCount: number;
  sourceFileCount: number;
  retainedBytes: number;
  archiveBytes: number;
  treeTruncated: boolean;
};

export type SnapshotDetailRow = SnapshotSummaryRow & {
  tree: SnapshotTreeEntry[];
  sourceFiles: SnapshotSourceFile[];
  fetchedAt: Date;
};

export type NewSnapshotValues = Omit<RepositorySnapshotInsert, "id" | "createdAt" | "fetchedAt">;

export type AnalysisReportUpdate = Partial<
  Pick<
    AnalysisReportInsert,
    | "repositoryId"
    | "snapshotId"
    | "repositoryOwner"
    | "repositoryName"
    | "status"
    | "stage"
    | "errorCode"
    | "errorMessage"
    | "startedAt"
    | "completedAt"
    | "result"
    | "analyzerVersion"
    | "aiModel"
    | "promptVersion"
    | "aiInsights"
  >
>;

const ANALYSIS_REPORT_STATUS_COLUMNS = {
  id: analysisReports.id,
  repositoryId: analysisReports.repositoryId,
  snapshotId: analysisReports.snapshotId,
  repositoryOwner: analysisReports.repositoryOwner,
  repositoryName: analysisReports.repositoryName,
  status: analysisReports.status,
  stage: analysisReports.stage,
  errorCode: analysisReports.errorCode,
  errorMessage: analysisReports.errorMessage,
  createdAt: analysisReports.createdAt,
  updatedAt: analysisReports.updatedAt,
  startedAt: analysisReports.startedAt,
  completedAt: analysisReports.completedAt,
};

export type AnalysisReportStatusRow = Pick<
  AnalysisReportRow,
  keyof typeof ANALYSIS_REPORT_STATUS_COLUMNS
>;

const ANALYSIS_REPORT_DETAIL_COLUMNS = {
  ...ANALYSIS_REPORT_STATUS_COLUMNS,
  result: analysisReports.result,
  analyzerVersion: analysisReports.analyzerVersion,
  aiModel: analysisReports.aiModel,
  promptVersion: analysisReports.promptVersion,
  aiInsights: analysisReports.aiInsights,
};

export type AnalysisReportDetailRow = AnalysisReportStatusRow & {
  result: unknown | null;
  analyzerVersion: string | null;
  aiModel: string | null;
  promptVersion: string | null;
  aiInsights: unknown | null;
};

const SNAPSHOT_SUMMARY_COLUMNS = {
  id: repositorySnapshots.id,
  commitSha: repositorySnapshots.commitSha,
  fileCount: repositorySnapshots.fileCount,
  sourceFileCount: repositorySnapshots.sourceFileCount,
  retainedBytes: repositorySnapshots.retainedBytes,
  archiveBytes: repositorySnapshots.archiveBytes,
  treeTruncated: repositorySnapshots.treeTruncated,
};

export async function upsertRepository(values: UpsertRepositoryValues): Promise<RepositoryRow> {
  const db = getDb();
  const now = new Date();

  const [row] = await db
    .insert(repositories)
    .values({
      ...values,
      firstIngestedAt: now,
      lastIngestedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: repositories.githubId,
      set: {
        owner: values.owner,
        name: values.name,
        fullName: values.fullName,
        htmlUrl: values.htmlUrl,
        description: values.description,
        defaultBranch: values.defaultBranch,
        primaryLanguage: values.primaryLanguage,
        license: values.license,
        topics: values.topics,
        stars: values.stars,
        forks: values.forks,
        isArchived: values.isArchived,
        isFork: values.isFork,
        pushedAt: values.pushedAt,
        githubCreatedAt: values.githubCreatedAt,
        lastIngestedAt: now,
        updatedAt: now,
      },
    })
    .returning();

  if (!row) throw new Error("Repository upsert returned no row.");
  return row;
}

export async function createQueuedAnalysisReport(input: {
  owner: string;
  name: string;
  sessionId: string;
}): Promise<AnalysisReportRow> {
  const [row] = await getDb()
    .insert(analysisReports)
    .values({
      repositoryOwner: input.owner,
      repositoryName: input.name,
      sessionId: input.sessionId,
      status: "queued",
      stage: "queued",
    })
    .returning();

  if (!row) throw new Error("Analysis report insert returned no row.");
  return row;
}

export async function getAnalysisReportById(
  id: string,
): Promise<AnalysisReportStatusRow | undefined> {
  const [row] = await getDb()
    .select(ANALYSIS_REPORT_STATUS_COLUMNS)
    .from(analysisReports)
    .where(eq(analysisReports.id, id))
    .limit(1);
  return row;
}

export async function getAnalysisReportForSession(
  id: string,
  sessionId: string,
): Promise<AnalysisReportStatusRow | undefined> {
  const [row] = await getDb()
    .select(ANALYSIS_REPORT_STATUS_COLUMNS)
    .from(analysisReports)
    .where(and(eq(analysisReports.id, id), eq(analysisReports.sessionId, sessionId)))
    .limit(1);
  return row;
}

export async function getAnalysisReportDetailForSession(
  id: string,
  sessionId: string,
): Promise<AnalysisReportDetailRow | undefined> {
  const [row] = await getDb()
    .select(ANALYSIS_REPORT_DETAIL_COLUMNS)
    .from(analysisReports)
    .where(and(eq(analysisReports.id, id), eq(analysisReports.sessionId, sessionId)))
    .limit(1);
  return row;
}

export async function claimQueuedReportForProcessing(
  id: string,
): Promise<AnalysisReportRow | undefined> {
  const now = new Date();
  const [row] = await getDb()
    .update(analysisReports)
    .set({
      status: "processing",
      stage: "fetching_repository",
      startedAt: now,
      updatedAt: now,
      errorCode: null,
      errorMessage: null,
      completedAt: null,
    })
    .where(and(eq(analysisReports.id, id), eq(analysisReports.status, "queued")))
    .returning();
  return row;
}

export async function updateAnalysisReport(
  id: string,
  patch: AnalysisReportUpdate,
): Promise<AnalysisReportRow | undefined> {
  const [row] = await getDb()
    .update(analysisReports)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(analysisReports.id, id))
    .returning();
  return row;
}

export async function markStaleReportFailed(
  id: string,
  cutoff: Date,
): Promise<AnalysisReportStatusRow | undefined> {
  const now = new Date();
  const [row] = await getDb()
    .update(analysisReports)
    .set({
      status: "failed",
      errorCode: "INGESTION_STALE",
      errorMessage: "The analysis was interrupted before it finished. Please try again.",
      completedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(analysisReports.id, id),
        inArray(analysisReports.status, ["queued", "processing"]),
        lt(analysisReports.updatedAt, cutoff),
      ),
    )
    .returning(ANALYSIS_REPORT_STATUS_COLUMNS);
  return row;
}

export type AnalysisHistoryFilterOptions = Pick<AnalysisHistoryQuery, "query" | "status">;
export type AnalysisHistoryListOptions = AnalysisHistoryFilterOptions &
  Pick<AnalysisHistoryQuery, "sort" | "page" | "pageSize">;

const ANALYSIS_HISTORY_COLUMNS = {
  id: analysisReports.id,
  repositoryOwner: analysisReports.repositoryOwner,
  repositoryName: analysisReports.repositoryName,
  status: analysisReports.status,
  stage: analysisReports.stage,
  errorCode: analysisReports.errorCode,
  errorMessage: analysisReports.errorMessage,
  createdAt: analysisReports.createdAt,
  updatedAt: analysisReports.updatedAt,
  startedAt: analysisReports.startedAt,
  completedAt: analysisReports.completedAt,
  hasResult: sql<boolean>`${analysisReports.result} is not null`,
  analysisStatus: sql<string | null>`${analysisReports.result} ->> 'status'`,
  resultIsObject: sql<boolean>`coalesce(jsonb_typeof(${analysisReports.result}) = 'object', false)`,
  scoreShapeValid: sql<boolean>`(
    coalesce(jsonb_typeof(${analysisReports.result} -> 'score') = 'object', false)
    and coalesce(jsonb_typeof(${analysisReports.result} -> 'score' -> 'value') in ('number', 'null'), false)
    and coalesce(jsonb_typeof(${analysisReports.result} -> 'score' -> 'max') = 'number', false)
  )`,
  scoreValueRaw: sql<string | null>`${analysisReports.result} -> 'score' ->> 'value'`,
  scoreMaxRaw: sql<string | null>`${analysisReports.result} -> 'score' ->> 'max'`,
  findingsIsArray: sql<boolean>`coalesce(jsonb_typeof(${analysisReports.result} -> 'findings') = 'array', false)`,
  findingCount: sql<number | null>`case
    when coalesce(jsonb_typeof(${analysisReports.result} -> 'findings') = 'array', false)
    then jsonb_array_length(${analysisReports.result} -> 'findings')
    else null
  end`,
};

function buildAnalysisHistoryWhere(sessionId: string, filters: AnalysisHistoryFilterOptions): SQL {
  const conditions: SQL[] = [eq(analysisReports.sessionId, sessionId)];

  if (filters.status !== "all") {
    conditions.push(eq(analysisReports.status, filters.status));
  }

  const normalizedQuery = filters.query.trim();
  if (normalizedQuery.length > 0) {
    const pattern = `%${escapeLikePattern(normalizedQuery)}%`;
    conditions.push(
      sql`(${analysisReports.repositoryOwner} || '/' || ${analysisReports.repositoryName}) ilike ${pattern} escape '!'`,
    );
  }

  return and(...conditions) ?? eq(analysisReports.sessionId, sessionId);
}

function getAnalysisHistoryOrderBy(sort: AnalysisHistorySort): SQL[] {
  switch (sort) {
    case "oldest":
      return [asc(analysisReports.createdAt), asc(analysisReports.id)];
    case "updated":
      return [
        desc(analysisReports.updatedAt),
        desc(analysisReports.createdAt),
        desc(analysisReports.id),
      ];
    case "name":
      return [
        asc(
          sql`lower(${analysisReports.repositoryOwner} || '/' || ${analysisReports.repositoryName})`,
        ),
        desc(analysisReports.createdAt),
        desc(analysisReports.id),
      ];
    case "newest":
    default:
      return [desc(analysisReports.createdAt), desc(analysisReports.id)];
  }
}

export async function listAnalysisReportsForSession(
  sessionId: string,
  options: AnalysisHistoryListOptions,
): Promise<AnalysisHistoryProjection[]> {
  const page = Math.max(1, Math.trunc(options.page));
  const pageSize = Math.min(50, Math.max(1, Math.trunc(options.pageSize)));
  const offset = (page - 1) * pageSize;

  return getDb()
    .select(ANALYSIS_HISTORY_COLUMNS)
    .from(analysisReports)
    .where(buildAnalysisHistoryWhere(sessionId, options))
    .orderBy(...getAnalysisHistoryOrderBy(options.sort))
    .limit(pageSize)
    .offset(offset);
}

export async function countAnalysisReportsForSession(
  sessionId: string,
  filters: AnalysisHistoryFilterOptions,
): Promise<number> {
  const [row] = await getDb()
    .select({ total: count() })
    .from(analysisReports)
    .where(buildAnalysisHistoryWhere(sessionId, filters));

  return row?.total ?? 0;
}

export async function getAnalysisHistorySummaryForSession(
  sessionId: string,
): Promise<DashboardSummaryDto> {
  const countWhere = (condition: SQL) =>
    sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

  const [row] = await getDb()
    .select({
      totalReports: count(),
      ingestionCompleted: countWhere(sql`${analysisReports.status} = 'completed'`),
      analysesCompleted: countWhere(
        sql`${analysisReports.status} = 'completed' and ${analysisReports.result} ->> 'status' = 'completed'`,
      ),
      inProgress: countWhere(sql`${analysisReports.status} in ('queued', 'processing')`),
      ingestionFailed: countWhere(sql`${analysisReports.status} = 'failed'`),
    })
    .from(analysisReports)
    .where(eq(analysisReports.sessionId, sessionId));

  return {
    totalReports: row?.totalReports ?? 0,
    ingestionCompleted: row?.ingestionCompleted ?? 0,
    analysesCompleted: row?.analysesCompleted ?? 0,
    inProgress: row?.inProgress ?? 0,
    ingestionFailed: row?.ingestionFailed ?? 0,
  };
}

export async function markStaleReportsFailedForSession(
  sessionId: string,
  cutoff: Date,
): Promise<number> {
  const now = new Date();
  const rows = await getDb()
    .update(analysisReports)
    .set({
      status: "failed",
      errorCode: "INGESTION_STALE",
      errorMessage: "The analysis was interrupted before it finished. Please try again.",
      completedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(analysisReports.sessionId, sessionId),
        inArray(analysisReports.status, ["queued", "processing"]),
        lt(analysisReports.updatedAt, cutoff),
      ),
    )
    .returning({ id: analysisReports.id });

  return rows.length;
}

export async function consumeRateLimitWindow(input: {
  scope: string;
  keyHash: string;
  windowStart: Date;
  expiresAt: Date;
}): Promise<number> {
  const [row] = await getDb()
    .insert(rateLimitWindows)
    .values({
      scope: input.scope,
      keyHash: input.keyHash,
      windowStart: input.windowStart,
      requestCount: 1,
      expiresAt: input.expiresAt,
    })
    .onConflictDoUpdate({
      target: [rateLimitWindows.scope, rateLimitWindows.keyHash, rateLimitWindows.windowStart],
      set: {
        requestCount: sql`${rateLimitWindows.requestCount} + 1`,
      },
    })
    .returning({ requestCount: rateLimitWindows.requestCount });

  if (!row) throw new Error("Rate limit upsert returned no row.");
  return row.requestCount;
}

export async function deleteExpiredRateLimitWindows(now: Date): Promise<number> {
  const rows = await getDb()
    .delete(rateLimitWindows)
    .where(lt(rateLimitWindows.expiresAt, now))
    .returning({ scope: rateLimitWindows.scope });
  return rows.length;
}

export async function getRepositorySummary(repositoryId: string) {
  const [row] = await getDb()
    .select({
      owner: repositories.owner,
      name: repositories.name,
      fullName: repositories.fullName,
      htmlUrl: repositories.htmlUrl,
      description: repositories.description,
      defaultBranch: repositories.defaultBranch,
      primaryLanguage: repositories.primaryLanguage,
      license: repositories.license,
      stars: repositories.stars,
      forks: repositories.forks,
      isArchived: repositories.isArchived,
    })
    .from(repositories)
    .where(eq(repositories.id, repositoryId))
    .limit(1);
  return row;
}

export async function getSnapshotSummaryById(
  snapshotId: string,
): Promise<SnapshotSummaryRow | undefined> {
  const [row] = await getDb()
    .select(SNAPSHOT_SUMMARY_COLUMNS)
    .from(repositorySnapshots)
    .where(eq(repositorySnapshots.id, snapshotId))
    .limit(1);
  return row;
}

export async function getSnapshotDetailById(
  snapshotId: string,
): Promise<SnapshotDetailRow | undefined> {
  // Full snapshot detail (including source contents) stays server-side and is
  // never selected by the public status API.
  const [row] = await getDb()
    .select({
      ...SNAPSHOT_SUMMARY_COLUMNS,
      tree: repositorySnapshots.tree,
      sourceFiles: repositorySnapshots.sourceFiles,
      fetchedAt: repositorySnapshots.fetchedAt,
    })
    .from(repositorySnapshots)
    .where(eq(repositorySnapshots.id, snapshotId))
    .limit(1);
  return row;
}

export async function getSnapshotSummaryByCommit(
  repositoryId: string,
  commitSha: string,
): Promise<SnapshotSummaryRow | undefined> {
  const [row] = await getDb()
    .select(SNAPSHOT_SUMMARY_COLUMNS)
    .from(repositorySnapshots)
    .where(
      and(
        eq(repositorySnapshots.repositoryId, repositoryId),
        eq(repositorySnapshots.commitSha, commitSha),
      ),
    )
    .limit(1);
  return row;
}

export async function createSnapshotIfAbsent(
  values: NewSnapshotValues,
): Promise<SnapshotSummaryRow> {
  const db = getDb();

  const [inserted] = await db
    .insert(repositorySnapshots)
    .values(values)
    .onConflictDoNothing({
      target: [repositorySnapshots.repositoryId, repositorySnapshots.commitSha],
    })
    .returning(SNAPSHOT_SUMMARY_COLUMNS);

  if (inserted) return inserted;

  const existing = await getSnapshotSummaryByCommit(values.repositoryId, values.commitSha);
  if (!existing) throw new Error("Snapshot insert conflicted but no existing snapshot was found.");
  return existing;
}

/**
 * Keeps storage small for the Neon Free tier: only the newest `keep` snapshots
 * per repository remain. Reports that pointed at older snapshots keep their
 * rows because the foreign key uses ON DELETE SET NULL.
 */
export async function pruneRepositorySnapshots(
  repositoryId: string,
  keep = 3,
  protectedSnapshotId?: string,
): Promise<number> {
  const db = getDb();

  const rows = await db
    .select({ id: repositorySnapshots.id })
    .from(repositorySnapshots)
    .where(eq(repositorySnapshots.repositoryId, repositoryId))
    .orderBy(desc(repositorySnapshots.createdAt), desc(repositorySnapshots.id));

  const keepIds = new Set(rows.slice(0, Math.max(0, keep)).map((snapshot) => snapshot.id));
  if (protectedSnapshotId) keepIds.add(protectedSnapshotId);

  const staleIds = rows
    .filter((snapshot) => !keepIds.has(snapshot.id))
    .map((snapshot) => snapshot.id);
  if (staleIds.length === 0) return 0;

  const deleted = await db
    .delete(repositorySnapshots)
    .where(inArray(repositorySnapshots.id, staleIds))
    .returning({ id: repositorySnapshots.id });

  return deleted.length;
}
