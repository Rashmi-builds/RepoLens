# Server layer

This directory contains backend-only code. Nothing in `src/server` may be imported from Client Components.

## Modules

| Folder      | Stage | Responsibility                                                                                                                                                  |
| ----------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `github/`   | 2, 7  | Octokit client, repository metadata, tarball download, bounded in-memory extraction, E2E loopback origin guard                                                  |
| `db/`       | 2–7   | Drizzle schema, client, queries, generated SQL migrations, rate-limit window persistence                                                                        |
| `services/` | 2–7   | Orchestration for queued analyses, deterministic analysis persistence, AI explanations, report data, session-scoped dashboard/history reads, stale-job recovery |
| `http/`     | 2–7   | Error mapping, request validation, signed anonymous sessions, PostgreSQL-backed fixed-window rate limiting                                                      |
| `analysis/` | 3     | Deterministic engine: language stats, tech stack, structure, quality rules, scoring                                                                             |
| `ai/`       | 4     | Provider config/adapter, Ollama preflight, prompts, strict Zod output schema, bounded context, state resolution                                                 |

## Boundary rules

1. **Adapters at the edges.** GitHub, AI, and database access sit behind small interfaces so tests can inject fakes.
2. **Pure analysis functions.** `analysis/` must not import Next.js, database, or network modules.
3. **No repository execution.** Downloaded archives are parsed as text only; dependencies are never installed and code is never executed.
4. **Secrets stay here.** Server environment variables are read through `src/env.ts` and never exposed to the client.
5. **Versioned snapshots.** Persisted reports include columns for analyzer version, prompt version, AI model, and the nullable `ai_insights` JSONB state. Stage 3 populates `result` and `analyzer_version`; Stage 4 populates `ai_model` and `prompt_version` only after successful AI generation.

## Stage 7 rate limiting and E2E guards

- `src/server/http/rate-limit.ts` enforces fixed-window limits stored in Neon PostgreSQL (`rate_limit_windows`, migration `0002_stage7_rate_limits.sql`). There is no Redis, Upstash, or in-memory production counter.
- Keys are HMAC-SHA256 hashes of `${scope}:${identifier}` using `SESSION_SECRET`, so raw session IDs and IP addresses are never persisted. Session-scoped endpoints use `session:<sessionId>` and fall back to `ip:<clientIp>` when no valid session cookie exists.
- Trusted forwarding headers (`x-forwarded-for`, `x-real-ip`) are only parsed when `VERCEL=1` or `RENDER=true`; all other environments share a single `local` IP bucket so spoofed headers cannot bypass limits.
- Policies: `POST /api/analyses` 10/min per IP; `GET /api/analyses` 60/min; `GET /api/analyses/[id]` 120/min; deterministic analysis server action 30/min; AI explanations server action 10 per 5 minutes (session-scoped for actions). Requests over the limit receive `429` with a safe `RATE_LIMITED` error and `Retry-After` (JSON API routes include `Cache-Control: no-store`; server actions return an accessible error state).
- `consumeRateLimitWindow` atomically increments the composite-key row `(scope, key_hash, window_start)`. `deleteExpiredRateLimitWindows` runs best-effort on the first hit of each window and never blocks a request. The migration opens with `CREATE TABLE "rate_limit_windows"`; it must be applied with `pnpm db:migrate` and is never applied by the app automatically.
- `tests/e2e/global-setup.ts` runs Drizzle migrations and truncates test tables only against a loopback database whose name contains `e2e`. E2E is gated by `E2E_TEST_MODE=1`; `src/server/github/client.ts` accepts `GITHUB_API_BASE_URL` only then, only for a credential-free loopback HTTP(S) origin with no path/query/fragment, and fails closed otherwise.
- `src/proxy.ts` + `src/lib/security-headers.ts` own per-request CSP nonces and security headers; `src/server` has no CSP logic. `src/app/layout.tsx` reads the request-only `x-nonce` header to nonce the external `public/theme-init.js` script and Next.js framework output.

## Stage 6 dashboard and history flow

- `GET /api/analyses` and the `/dashboard` + `/dashboard/history` Server Components share `src/server/services/history.ts`, so the API and pages apply identical session scoping, stale-run recovery, filtering, sorting, pagination, and DTO mapping.
- `src/server/db/queries.ts` adds session-scoped `listAnalysisReportsForSession`, `countAnalysisReportsForSession`, `getAnalysisHistorySummaryForSession`, and `markStaleReportsFailedForSession`. Every list/count/summary/update query includes `session_id = <verified session>`; request data never supplies a session id.
- History reads recover stale `queued`/`processing` rows for the session before counting, using the same 3-minute cutoff and safe `INGESTION_STALE` error as status polling. The recovery update is conditional on session, active status, and `updated_at < cutoff`.
- List rows project only status/stage/safe error/timestamps plus lightweight JSONB extracts (`status`, score value/max, findings array length/shape markers). Full `result`, `ai_insights`, and snapshot/source JSONB are never selected. Malformed or legacy analysis JSON maps to `unknown` with null metrics.
- Search uses parameterized `ILIKE` on `owner || '/' || name` with `!` escaping for `%`, `_`, and `!`; sorting always includes deterministic `id` tie-breakers. Offset pagination clamps pages after counting; the UI and API both reject invalid query parameters. Stage 6 added no new schema, migration, environment variable, paid service, or dependency. Cross-instance rate limiting is added in Stage 7 using the existing Neon PostgreSQL database.

## Stage 4 AI explanation flow

- `GET /report/[id]` resolves a read-only `AiInsightsState` alongside the deterministic analysis. AI UI renders only when deterministic analysis is completed; ingestion (`processAnalysisReport`) never calls an AI provider.
- `src/server/ai/config.ts` tolerantly parses optional `AI_PROVIDER`, `AI_MODEL`, and `AI_API_KEY` without throwing. `ollama` is the recommended free local provider and needs no key; `google`, `openrouter`, and `groq` are optional free-tier alternatives with fixed endpoints. Provider values are limited to 32 characters and model values to 200 characters; OpenRouter model IDs must end in `:free`. Unsupported/legacy provider names, non-free OpenRouter models, oversized values, and incomplete config become safe UI states, never report failures. Google and Groq free-tier availability is controlled by the provider and cannot be guaranteed by RepoLens; paid billing, paid models, and paid API services are never enabled.
- `src/server/ai/context.ts` builds a bounded payload from deterministic result metadata and at most 10 findings (ordered by severity, rule, path, finding id). It excludes source content, evidence excerpts, and the score. `src/server/ai/prompt.ts` pins `AI_PROMPT_VERSION` and instructs the model to treat supplied data as untrusted and to return JSON only.
- `src/server/ai/provider.ts` uses one OpenAI-compatible `fetch` adapter with timeouts that stay active through the full response body and safe error mapping (no provider bodies, API keys, or raw exceptions in errors). For Ollama it briefly checks `GET http://localhost:11434/api/tags` (cached ~15s, short timeout) and verifies the configured model, normalizing `:latest`; it never pulls or warm-starts models. Timeouts and 5xx responses map to smaller-model/memory guidance.
- `src/server/ai/validate.ts` runs a strict Zod schema (rejecting extra keys like `score` or `findings`) and verifies every `findingId` is one of the supplied IDs with no duplicates. Invalid output becomes a safe stored failed state.
- `generateAiInsightsForReport` is manual and session-scoped (`getAnalysisReportDetailForSession` re-checks ownership via the server action). Concurrent requests for the same report/session share one in-flight promise. Successful runs store `ai_insights` plus `ai_model`/`prompt_version`; failures store only a safe failed state and never modify `result` or `analyzer_version`. Cached completed results become stale when analyzer version, prompt version, provider, or model changes. Stored completed insights stay visible in the report UI even if AI configuration is later removed; when analyzer or prompt versions differ they render as stale without a regenerate action.
- The Stage 4 migration adds the nullable `analysis_reports.ai_insights` JSONB column. It is required before using the Stage 4 report UI and is not applied automatically by tests or builds.

## Stage 3 analysis flow

- `processAnalysisReport` transitions a report to stage `analyzing` after saving or reusing a stored snapshot, then calls `runAnalysisForStoredSnapshot`. That service re-reads the snapshot by id through `getSnapshotDetailById`, runs the pure `analyzeSnapshot` engine, validates the shape, and returns the result for persistence with `analyzer_version`.
- `runAnalysisForStoredSnapshot` converts failures into a safe `status: "failed"` analysis result. The outer report remains `completed` with its stored snapshot, so ingestion work is preserved and the user can retry.
- `runDeterministicAnalysisForReport` supports legacy completed reports with `result = null`. It requires both report id and session id, re-checks ownership through `getAnalysisReportDetailForSession`, and is exposed through the session-scoped server action used by the report page.
- `analysis/` is pure and framework-free: it receives only `tree` and `sourceFiles` from a stored snapshot, never request data. Its Zod result schema in `result-schema.ts` enforces that every finding has a non-empty evidence path.
- Results are persisted as JSONB with explicit coverage limitations (retained files, truncated trees, no retained code). Deterministic scoring and rule findings cover only retained text files; vendored/build/generated/binary files and lockfiles remain excluded.

## Stage 2 request flow

- `POST /api/analyses` validates input, creates a queued `analysis_reports` row tied to the signed session id, returns `202`, and schedules `processAnalysisReport` with Next's `after()`.
- `processAnalysisReport` claims the queued row, fetches public repository metadata and the default-branch commit through Octokit, downloads the exact-commit tarball, extracts it in memory within fixed limits, stores a snapshot (reusing an existing one for the same commit), and marks the report completed or failed with a safe error.
- `GET /api/analyses/[id]` checks the session cookie, loads only lightweight report columns plus compact repository/snapshot summaries, and never returns stored source contents. If an active report has not updated for 3 minutes, the poll marks it failed so the user can retry.
- Runtime configuration stays optional at import/build time and is parsed lazily. Missing or invalid configuration (`DATABASE_URL`, `SESSION_SECRET`, or another schema field) becomes a safe `503 SERVICE_NOT_CONFIGURED` from the API when accessed; a missing database schema (`42P01`/`42703`) becomes `503 DATABASE_NOT_MIGRATED`. `GITHUB_TOKEN` is optional and anonymous public access works without it.
- Environment validation errors report only variable names and never log values.
- Route handlers use the Node.js runtime by default (`pg`, Node streams, and `zlib` require it). `cacheComponents` is intentionally not enabled: the root layout reads request headers for the per-request CSP nonce and route handlers call `connection()`, so pages and APIs render dynamically per request.
- Drizzle Kit reads `.env.local` through `drizzle.config.ts`; runtime queries use pooled `DATABASE_URL`, while migrations use direct `DATABASE_URL_UNPOOLED`.
