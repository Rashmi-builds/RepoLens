# Server layer

This directory contains backend-only code. Nothing in `src/server` may be imported from Client Components.

## Modules

| Folder      | Stage | Responsibility                                                                             |
| ----------- | ----- | ------------------------------------------------------------------------------------------ |
| `github/`   | 2     | Octokit client, repository metadata, tarball download, bounded in-memory extraction        |
| `db/`       | 2     | Drizzle schema, client, queries, and generated SQL migrations                              |
| `services/` | 2     | Orchestration for queued analyses, ingestion progress, snapshots, and stale-job recovery   |
| `http/`     | 2     | Error mapping, request validation, signed anonymous sessions (rate limiting arrives later) |
| `analysis/` | 3     | Deterministic engine: language stats, tech stack, structure, quality, issues, scoring      |
| `ai/`       | 4     | Provider adapter, prompts, Zod output schemas, context selection                           |

## Boundary rules

1. **Adapters at the edges.** GitHub, AI, and database access sit behind small interfaces so tests can inject fakes.
2. **Pure analysis functions.** `analysis/` must not import Next.js, database, or network modules.
3. **No repository execution.** Downloaded archives are parsed as text only; dependencies are never installed and code is never executed.
4. **Secrets stay here.** Server environment variables are read through `src/env.ts` and never exposed to the client.
5. **Versioned snapshots.** Persisted reports include columns for analyzer version, prompt version, and AI model; Stage 2 leaves them null until Stages 3/4 populate them.

## Stage 2 request flow

- `POST /api/analyses` validates input, creates a queued `analysis_reports` row tied to the signed session id, returns `202`, and schedules `processAnalysisReport` with Next's `after()`.
- `processAnalysisReport` claims the queued row, fetches public repository metadata and the default-branch commit through Octokit, downloads the exact-commit tarball, extracts it in memory within fixed limits, stores a snapshot (reusing an existing one for the same commit), and marks the report completed or failed with a safe error.
- `GET /api/analyses/[id]` checks the session cookie, loads only lightweight report columns plus compact repository/snapshot summaries, and never returns stored source contents. If an active report has not updated for 3 minutes, the poll marks it failed so the user can retry.
- Runtime configuration stays optional at import/build time and is parsed lazily. Missing or invalid configuration (`DATABASE_URL`, `SESSION_SECRET`, or another schema field) becomes a safe `503 SERVICE_NOT_CONFIGURED` from the API when accessed; a missing database schema (`42P01`/`42703`) becomes `503 DATABASE_NOT_MIGRATED`. `GITHUB_TOKEN` is optional and anonymous public access works without it.
- Environment validation errors report only variable names and never log values.
- Route handlers use the Node.js runtime by default (`pg`, Node streams, and `zlib` require it). With `cacheComponents` enabled, Next.js does not allow the `runtime` segment config on route files.
- Drizzle Kit reads `.env.local` through `drizzle.config.ts`; runtime queries use pooled `DATABASE_URL`, while migrations use direct `DATABASE_URL_UNPOOLED`.
