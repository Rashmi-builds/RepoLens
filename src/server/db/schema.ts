import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type {
  AnalysisStage,
  AnalysisStatus,
  SnapshotSourceFile,
  SnapshotTreeEntry,
} from "@/types/analysis";
import type { StoredAiInsights } from "@/types/ai-insights";

export const analysisStatusEnum = pgEnum("analysis_status", [
  "queued",
  "processing",
  "completed",
  "failed",
]);

export const repositories = pgTable(
  "repositories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    githubId: bigint("github_id", { mode: "number" }).notNull(),
    owner: text("owner").notNull(),
    name: text("name").notNull(),
    fullName: text("full_name").notNull(),
    htmlUrl: text("html_url").notNull(),
    description: text("description"),
    defaultBranch: text("default_branch").notNull(),
    primaryLanguage: text("primary_language"),
    license: text("license"),
    topics: jsonb("topics").$type<string[]>().notNull().default([]),
    stars: integer("stars").notNull().default(0),
    forks: integer("forks").notNull().default(0),
    isArchived: boolean("is_archived").notNull().default(false),
    isFork: boolean("is_fork").notNull().default(false),
    pushedAt: timestamp("pushed_at", { withTimezone: true }),
    githubCreatedAt: timestamp("github_created_at", { withTimezone: true }),
    firstIngestedAt: timestamp("first_ingested_at", { withTimezone: true }).notNull().defaultNow(),
    lastIngestedAt: timestamp("last_ingested_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("repositories_github_id_idx").on(table.githubId),
    index("repositories_full_name_idx").on(table.fullName),
  ],
);

export const repositorySnapshots = pgTable(
  "repository_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repositoryId: uuid("repository_id")
      .notNull()
      .references(() => repositories.id, { onDelete: "cascade" }),
    commitSha: varchar("commit_sha", { length: 40 }).notNull(),
    tree: jsonb("tree").$type<SnapshotTreeEntry[]>().notNull(),
    sourceFiles: jsonb("source_files").$type<SnapshotSourceFile[]>().notNull(),
    fileCount: integer("file_count").notNull(),
    sourceFileCount: integer("source_file_count").notNull(),
    retainedBytes: integer("retained_bytes").notNull(),
    archiveBytes: integer("archive_bytes").notNull(),
    treeTruncated: boolean("tree_truncated").notNull().default(false),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("repository_snapshots_repository_commit_idx").on(
      table.repositoryId,
      table.commitSha,
    ),
    index("repository_snapshots_repository_created_idx").on(table.repositoryId, table.createdAt),
  ],
);

export const analysisReports = pgTable(
  "analysis_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    repositoryId: uuid("repository_id").references(() => repositories.id, {
      onDelete: "set null",
    }),
    snapshotId: uuid("snapshot_id").references(() => repositorySnapshots.id, {
      onDelete: "set null",
    }),
    repositoryOwner: text("repository_owner").notNull(),
    repositoryName: text("repository_name").notNull(),
    sessionId: uuid("session_id").notNull(),
    status: analysisStatusEnum("status").$type<AnalysisStatus>().notNull().default("queued"),
    stage: text("stage").$type<AnalysisStage>().notNull().default("queued"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    analyzerVersion: text("analyzer_version"),
    result: jsonb("result"),
    aiModel: text("ai_model"),
    promptVersion: text("prompt_version"),
    aiInsights: jsonb("ai_insights").$type<StoredAiInsights | null>(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("analysis_reports_session_created_idx").on(table.sessionId, table.createdAt),
    index("analysis_reports_repository_created_idx").on(table.repositoryId, table.createdAt),
    index("analysis_reports_status_idx").on(table.status),
  ],
);

export const rateLimitWindows = pgTable(
  "rate_limit_windows",
  {
    scope: text("scope").notNull(),
    keyHash: text("key_hash").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    requestCount: integer("request_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.keyHash, table.windowStart] }),
    index("rate_limit_windows_expires_at_idx").on(table.expiresAt),
  ],
);

export type RepositoryRow = typeof repositories.$inferSelect;
export type RepositoryInsert = typeof repositories.$inferInsert;
export type RepositorySnapshotRow = typeof repositorySnapshots.$inferSelect;
export type RepositorySnapshotInsert = typeof repositorySnapshots.$inferInsert;
export type AnalysisReportRow = typeof analysisReports.$inferSelect;
export type AnalysisReportInsert = typeof analysisReports.$inferInsert;
