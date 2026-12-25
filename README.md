# RepoLens

**AI-powered GitHub repository analyzer.** Paste a public repository URL and get a clear report on its technology stack, code quality, structure, and potential issues.

> **Status:** Stage 7 implementation complete — Stage 6 live GitHub ingestion, Neon/Drizzle persistence, deterministic analysis with transparent scoring, optional AI explanations, reports, and session-scoped dashboard/history, plus strict nonce-based CSP and security headers, Neon-backed rate limiting, external theme initialization, and full-stack Playwright E2E coverage. Complete the [Stage 2 local setup](#stage-2-local-setup-neon-free), apply all migrations (including Stage 7 rate limits), and see [Stage 7 hardening and E2E](#stage-7-hardening-and-e2e) to run the test suite. Production deployment and applying the Stage 7 migration to Neon still require separate operator approval.

## Tech stack

**Current stack**

- [Next.js 16](https://nextjs.org) (App Router, Server Components, Route Handlers) + React 19
- TypeScript in strict mode (`noUncheckedIndexedAccess`, `noImplicitOverride`)
- [Tailwind CSS v4](https://tailwindcss.com) with CSS-first theme tokens and PostCSS
- [shadcn/ui](https://ui.shadcn.com) (Radix primitives, Nova preset, neutral palette) + Lucide icons
- [Zod](https://zod.dev) environment and request validation
- PostgreSQL on [Neon](https://neon.com) (Free plan) + [Drizzle ORM](https://orm.drizzle.team) over `pg`
- [Octokit](https://github.com/octokit/octokit.js) for GitHub REST metadata and tarball downloads
- `tar-stream` + Node `zlib` for bounded, in-memory archive inspection (nothing is written to disk or executed)
- HMAC-signed anonymous session cookie for report ownership
- Optional AI explanations via `fetch` + strict [Zod](https://zod.dev) validation: local Ollama by default, with optional free-tier Google AI Studio, OpenRouter, or Groq endpoints
- Native SVG and CSS report charts (score ring, severity/category/language bars, coverage meter) with no chart dependency
- Session-scoped dashboard and searchable analysis history with URL-driven filters, sorting, pagination, and lightweight JSONB projections
- Strict per-request nonce Content Security Policy and security headers via `src/proxy.ts` + `src/lib/security-headers.ts`, with no inline scripts or styles
- Neon PostgreSQL-backed fixed-window rate limiting for API routes and server actions using HMAC-keyed identifiers (no Upstash or Redis)
- Responsive landing page with dark-first theme, saved light mode, and reduced-motion support
- ESLint 9, Prettier, EditorConfig
- Vitest for deterministic engine, service, query, API, report view-model, security-header, and rate-limit tests
- Playwright E2E tests against a production build, loopback PostgreSQL, and an isolated loopback fake GitHub server
- pnpm, GitHub Actions CI (quality + PostgreSQL-backed E2E job)

> **Free-tier only:** RepoLens is a student learning project with a ₹0 budget. Stages 2–7 use Neon's Free plan (no credit card), anonymous GitHub access by default (60 requests/hour per IP), PostgreSQL for rate limiting, and native SVG/CSS charts with no paid dependency. AI explanations are optional and designed for free local Ollama; optional cloud providers are limited to free-tier keys. No paid APIs, paid hosting, chart packages, Redis, or Upstash are required.

> **Bundler note:** scripts use the bundled Webpack (`next dev --webpack`, `next build --webpack`). Next.js 16's Turbopack requires native SWC bindings, which some managed machines block with Application Control policies. `@next/swc-wasm-nodejs` is installed so the WebAssembly SWC fallback is always available.

**Planned for feature stages**

| Area            | Choice                                               |
| --------------- | ---------------------------------------------------- |
| Animation       | Motion                                               |
| Static analysis | TypeScript compiler API, secretlint, OSV.dev         |
| Extra testing   | Testing Library, MSW (on top of Vitest + Playwright) |

Stage 7 is implemented without adding a paid service or unnecessary dependency: rate limiting stays on the existing Neon PostgreSQL database, and E2E uses loopback PostgreSQL, a loopback fake GitHub server, and Playwright Chromium.

## Architecture

RepoLens is a single Next.js application with a strict boundary between presentation and backend domain code.

```text
Browser
  │
  ▼
Next.js
  ├── src/app          pages, layouts, route handlers
  ├── src/components   UI, report, dashboard, marketing
  ├── src/lib          shared client-safe utilities
  ├── src/server       backend domain (server-only)
  │   ├── github       Octokit, archive fetch/extract, E2E guard
  │   ├── analysis     deterministic engine
  │   ├── ai           prompts, schemas, provider adapter
  │   ├── db           Drizzle schema, queries, rate-limit windows
  │   ├── services     orchestration
  │   └── http         errors, validation, sessions, rate limiting
  └── src/proxy.ts     per-request CSP nonce and security headers
```

**Principles**

- Adapters at the edges for GitHub, AI, and persistence so tests can use fakes.
- Pure, deterministic analysis functions with no framework imports.
- Versioned report snapshots keyed by repository commit SHA.
- Repository code is parsed, never installed, built, or executed.
- Client Components never import from `src/server`.

See [`src/server/README.md`](src/server/README.md) for the backend boundary notes.

## Getting started

### Prerequisites

- Node.js `>=20.9.0` (see `.nvmrc`)
- pnpm `12.11.2`

### Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

The landing page runs without secrets, but live analysis needs the Stage 2 setup below.

On Windows PowerShell, use `Copy-Item .env.example .env.local`. If PowerShell blocks `.ps1` shims, invoke `pnpm.cmd` instead of `pnpm`.

Open [http://localhost:3000](http://localhost:3000).

### Stage 2 local setup (Neon Free)

Stage 2 requires a PostgreSQL database and a session secret. Both stay local in `.env.local`, which is git-ignored. Never paste secrets into chat, issues, screenshots, or commits.

1. **Create a Neon project on the Free plan.**
   - Sign in at [neon.com](https://neon.com) and create one project (for example, `repolens`).
   - Choose the **Free** plan. It does not require a credit card. Do not enter payment details or upgrade.
   - In the project's **Connect** panel, copy both connection strings into `.env.local`:
     - `DATABASE_URL` — the **pooled** connection string (its host contains `-pooler`). The app uses this at runtime.
     - `DATABASE_URL_UNPOOLED` — the **direct** connection string. Only Drizzle migrations and Studio use this.

2. **Generate `SESSION_SECRET` locally** (32+ characters) and paste the output into `.env.local` yourself:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. **GitHub access is anonymous by default.** Leave `GITHUB_TOKEN` blank to use unauthenticated public GitHub API access (60 requests/hour per IP). Later, you can optionally create a free fine-grained token with public-repository read-only access (5,000 requests/hour); never grant write access.

4. **Apply the database migration** (reads `.env.local` through `drizzle.config.ts`):

   ```powershell
   pnpm.cmd db:migrate
   ```

5. **Start the app** (`pnpm.cmd dev`) and submit a small public repository URL. Progress is polled automatically, and the saved snapshot summary appears when ingestion completes.

**Neon Free limits (summary, updated December 2026):** the Free plan is permanent, requires no credit card, and does not auto-upgrade. Per project it includes 1 GB storage (20 GB per account), 100 CU-hours/month, 5 GB egress/month, 10 branches, and scale-to-zero after 5 minutes of inactivity. If compute or egress limits are reached, compute is suspended until the next billing cycle; if storage reaches 1 GB, writes are blocked (data is not deleted). Check [Neon pricing](https://neon.com/pricing) for the current terms.

**Stage 2 storage caps:** RepoLens rejects repositories GitHub reports larger than 30 MB, archives compressed above 20 MB, archives expanding beyond 75 MB inspected data or 8,000 entries, and keeps at most 250 allowlisted source files (128 KB each, 4 MB total) plus a 5,000-path tree. Only the latest 3 snapshots per repository are kept; older report rows remain but their snapshot link is cleared.

### Scripts

| Script              | Description                                                                |
| ------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`          | Start the development server                                               |
| `pnpm build`        | Create a production build                                                  |
| `pnpm start`        | Serve the production build                                                 |
| `pnpm lint`         | Run ESLint                                                                 |
| `pnpm typecheck`    | Run `tsc --noEmit`                                                         |
| `pnpm test`         | Run Vitest unit and service integration tests                              |
| `pnpm test:watch`   | Run Vitest in watch mode                                                   |
| `pnpm test:e2e`     | Run full-stack Playwright E2E tests (requires local PostgreSQL + Chromium) |
| `pnpm test:e2e:ui`  | Run Playwright E2E in UI mode                                              |
| `pnpm format`       | Format the project with Prettier                                           |
| `pnpm format:check` | Verify formatting without writing                                          |
| `pnpm db:generate`  | Generate a new SQL migration from the Drizzle schema                       |
| `pnpm db:migrate`   | Apply pending migrations using `DATABASE_URL_UNPOOLED`                     |
| `pnpm db:studio`    | Open Drizzle Studio (optional; uses the same direct connection)            |

### Environment variables

Copy `.env.example` to `.env.local` and fill values privately. Build-time validation keeps every variable optional so CI and the static landing page work without secrets; required values are checked when an API request runs. Missing or invalid configuration returns a safe `503 SERVICE_NOT_CONFIGURED` response, and a missing database schema returns `503 DATABASE_NOT_MIGRATED`.

| Variable                | Stage | Purpose                                                                                             |
| ----------------------- | ----- | --------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`   | 0     | Canonical app URL and metadata base (defaults to `http://localhost:3000`)                           |
| `DATABASE_URL`          | 2     | Neon **pooled** PostgreSQL connection string used by the app at runtime                             |
| `DATABASE_URL_UNPOOLED` | 2     | Neon **direct** connection string used only by Drizzle migrations/Studio                            |
| `GITHUB_TOKEN`          | 2     | Optional read-only public GitHub token; anonymous access is used when blank                         |
| `SESSION_SECRET`        | 2     | Required 32+ character secret for signing the anonymous session cookie                              |
| `AI_PROVIDER`           | 4     | Optional: `ollama` (free local, recommended), or free-tier `google`, `openrouter`, `groq`           |
| `AI_MODEL`              | 4     | Model name for the selected provider (`llama3.2:3b`; max 200 chars; OpenRouter must end in `:free`) |
| `AI_API_KEY`            | 4     | Key for an optional free-tier cloud provider; never needed for Ollama                               |

Stage 7 rate limiting uses only `DATABASE_URL` and `SESSION_SECRET`; there are no Redis/Upstash variables. Playwright E2E sets its own isolated test values (`E2E_TEST_MODE=1`, loopback `E2E_DATABASE_URL`, loopback `GITHUB_API_BASE_URL`, fixed test `SESSION_SECRET`, blank AI/GitHub/paid-provider variables) in `playwright.config.ts`; do not put those test-only variables in `.env.local` for normal app use.

Never commit `.env.local` or real credentials. Only `.env.example` is tracked. If a service ever asks for a card or payment, stop and use a free alternative instead (for example, a local PostgreSQL database with the same `pg`/Drizzle code); never enter payment details.

### Stage 2 API and behavior

- `POST /api/analyses` validates `{ "url": "https://github.com/owner/repo" }`, creates a queued report owned by the signed anonymous session cookie, returns `202`, and starts ingestion after the response using Next.js `after()`.
- `GET /api/analyses/[id]` returns only status, stage, safe error, and a compact summary for the polling session. It never returns source contents or snapshot JSON.
- `GET /api/analyses` returns the session's lightweight analysis history with bounded `q`, `status`, `sort`, `page`, and `limit` query parameters. It returns `Cache-Control: no-store`, never creates a cookie, ignores request-supplied session identifiers, and returns `400 INVALID_QUERY` for invalid parameters. See [Stage 6 dashboard and analysis history](#stage-6-dashboard-and-analysis-history).
- `GET /report/[id]` is a session-scoped report page. It loads the actual repository metadata, stored snapshot file inventory (paths and sizes only), and persisted deterministic analysis result from Neon. It renders language stats, detected stack, project structure, rule-based findings with file-path evidence, and the transparent score. Completed Stage 2 reports that have a snapshot but no stored result show a manual "Run deterministic analysis" action. Optional AI explanations are separate from the deterministic result and never affect findings or scoring. The report shell, charts, findings explorer, loading skeleton, and error boundary are detailed under [Stage 5 report experience](#stage-5-report-experience). Source contents never leave the server.
- Anonymous sessions are signed with HMAC-SHA256, stored in an `HttpOnly`/`SameSite=Lax` cookie, `Secure` when `NEXT_PUBLIC_APP_URL` is HTTPS, and expire after 30 days.
- Repositories reported as private are rejected even when a token is configured. Rate-limit responses explain the wait time and mention the optional token without retrying.
- Ingestion runs in the Node.js runtime, inspects tarballs in memory only, rejects traversal/absolute paths and links, skips binaries, lockfiles, minified files, and vendor/build directories, and stores a bounded source snapshot.
- `after()` is best-effort rather than a durable queue (fine for Stage 2 local use). If a queued/processing report stops updating for 3 minutes, the next status poll marks it failed safely so it can be retried.
- Stale-run recovery, small request body limits (`8 KB`), and database timeouts are built in. Missing or invalid configuration maps to `503 SERVICE_NOT_CONFIGURED`, and a missing schema (`42P01`/`42703`) maps to `503 DATABASE_NOT_MIGRATED`. Stage 7 enforces per-route and per-action rate limits in PostgreSQL (see below).

### Stage 3 deterministic analysis

- The pure engine in `src/server/analysis/` receives only the stored snapshot `tree` and `sourceFiles`. Never request-supplied source. The service layer re-reads `repository_snapshots`, runs the engine, and persists the JSONB result plus `analyzer_version`. Deterministic analysis leaves AI fields untouched; `ai_insights`, `ai_model`, and `prompt_version` are populated only after successful manual AI generation.
- Stack detection uses local static mappings of real manifest contents and config paths. GitHub's `primaryLanguage` is never used as evidence. The Stage 3 manifest allowlist adds `go.mod`, `go.work`, Gradle build/settings files, `gradle.properties`, `*.csproj`, and `Directory.Build.*` files without changing existing extraction filters.
- Project structure summarizes stored tree paths (top-level directories, depth, test and documentation counts, CI/container config, monorepo indicators). Language stats use stored source paths and sizes.
- Quality rules are narrow line/lexical checks with file-path evidence: `js/eval`, `js/debugger`, `js/ts-ignore`, `js/eslint-disable`, `js/console-log`, `quality/todo-marker`, `quality/large-source-file`, `dependencies/wildcard-version`, and `testing/missing-test-script`.
- Scoring is transparent: start at 100, deduct 15 for high findings, 8 for medium, 3 for low, and 0 for info, with a maximum 30-point deduction per rule and every deduction recorded. If no retained source code files exist, `score.value` is `null` with an explicit reason. Findings are capped at 20 per rule and 100 total, and excerpts redact common secret-like tokens.
- Analysis failures are stored as a safe failed result while the completed ingestion report and snapshot are preserved. The report UI distinguishes `completed`, `failed`, and `not_run`, and the manual run action re-checks session ownership and reads only the stored snapshot (no GitHub request). The engine does not run dependency installs, code, or AI models and is not a full security audit.

### Stage 4 AI explanations (optional, free local-first)

AI explanations are optional and manually triggered from a completed deterministic report. Ingestion and deterministic analysis never call an AI provider. The AI feature only paraphrases the deterministic findings; it cannot add findings, change severities, or alter the score.

1. **Primary ₹0 setup — Ollama (no account, API key, or payment):**
   - Install [Ollama](https://ollama.com) for your OS and make sure it is running on `http://localhost:11434`.
   - Pull a small model that fits your laptop, for example `ollama pull llama3.2:3b`. Smaller or lighter models are fine if memory is tight.
   - In `.env.local` set `AI_PROVIDER=ollama` and `AI_MODEL=llama3.2:3b`, then restart `pnpm.cmd dev`.
   - RepoLens checks `GET /api/tags` briefly before offering or running generation (results are cached for a few seconds). It never pulls models for you. If Ollama is unreachable, the model is missing, or the request times out / runs out of memory, the report clearly shows "AI explanations are unavailable" with guidance (start Ollama, install the model, or try a smaller model) while the deterministic report and score stay intact.

2. **Optional free-tier cloud providers** (only if you already want one; free keys, no paid plan or card):
   - `AI_PROVIDER=google` — Google AI Studio free-tier key. Free-tier availability is controlled by Google and cannot be guaranteed by RepoLens.
   - `AI_PROVIDER=openrouter` — OpenRouter key with a model ID ending in `:free`; RepoLens rejects OpenRouter model IDs that do not end in `:free`.
   - `AI_PROVIDER=groq` — Groq free-tier key. Free-tier availability is controlled by Groq and cannot be guaranteed by RepoLens.
   - Set `AI_MODEL` and `AI_API_KEY` as well. `AI_MODEL` is limited to 200 characters and `AI_PROVIDER` to 32 characters; `AI_PROVIDER` must be one of the four listed values. Free tiers have their own rate limits, terms, and changing model availability. Only free-tier keys and models are supported: paid providers, paid billing, paid models, paid API services, and custom base URLs are not enabled. Keys stay server-side and are never returned to the browser, logged, stored in the database, or included in errors.

3. **Database migration:** Stage 4 adds a nullable `ai_insights` JSONB column to `analysis_reports`. Generate/review the migration with `pnpm.cmd db:generate --name stage4_ai_insights` and apply it with `pnpm.cmd db:migrate` before using AI explanations. AI generation is unavailable until the column exists, but deterministic analysis is unaffected. This migration is not applied automatically.

**Privacy and bounds:** AI prompts contain only repository owner/name, analyzer version, coverage counts and limitations, language/stack/structure summaries, and metadata for at most 10 deterministic findings (finding ID, rule ID, title, description, category, severity, path, and line). Source file contents, evidence excerpts, and the deterministic score are never sent. With Ollama, data stays on your computer; with an optional cloud provider, that metadata is sent to that provider under its terms. Responses must match a strict Zod schema — extra keys such as `score` or `findings`, unknown finding IDs, and duplicate finding IDs are rejected and saved as a safe failed state. Request timeouts cover the full provider response including the body. Cached AI results are marked stale when the analyzer version, prompt version, provider, or model changes. Stored completed AI explanations remain visible in the report UI even if AI configuration is later removed; if the analyzer version or prompt version has changed they are shown as stale without a regenerate action. A failed or unavailable AI state never changes the deterministic result.

### Stage 5 report experience

- `/report/[id]` is a read-only, session-scoped report with sticky section navigation (Overview, Analysis, Findings & AI, Snapshot), repository metadata, summary cards, and honest empty/not-run/failed/unavailable states. It never fabricates scores, findings, or grades; only stored deterministic results and stored AI text are rendered.
- Native charts use the existing theme tokens and no chart dependency: an SVG score ring, stacked severity distribution, category bars, language distribution, and a coverage meter. All percentage calculations guard against zero denominators, and the score card explains the deduction basis, including `Not scored` results when no retained code files exist.
- Findings are grouped by severity by default (high → medium → low → info) or by file, and can be filtered by severity or searched by title, path, rule, or category. Every card shows its stored file path, rule ID, category, description, and optional evidence excerpt. Counts and ordering are deterministic.
- Optional AI explanations remain non-scoring and manually triggered. Summary, provider/model metadata, limitations, stale state, and actions stay in the AI insights panel adjacent to findings. Completed or stale explanations that match a finding ID render inline inside that finding card (marked stale when applicable); any stored explanations that no longer match a finding remain visible in the AI panel as an unmatched fallback.
- `loading.tsx` mirrors the report layout, `error.tsx` is a report-level error boundary with a safe retry action and no error-detail leakage, and `not-found.tsx` preserves the invalid/missing/cross-session state. Source file contents are never rendered.

### Stage 6 dashboard and analysis history

- `/dashboard` shows only real persisted data for the current signed browser session: total reports, ingestion completed, deterministic analyses completed, in-progress ingestion, and failed ingestion counts, plus the five most recently created reports. A brand-new browser session shows zero counts and an honest empty state; no demo metrics are used.
- `/dashboard/history` lists every report submission separately (including repeated repositories and failed runs) and links each row to `/report/[id]`. It supports case-insensitive search over owner/repository name, ingestion-status filtering (`all`, `queued`, `processing`, `completed`, `failed`), sorting (`newest`, `oldest`, `updated`, `name`), and offset pagination.
- `GET /api/analyses` accepts the same history parameters: `q` (trimmed, max 100 characters), `status`, `sort`, `page` (1–100000), and `limit` (1–50, default 10). Responses include lightweight report rows, pagination metadata, and normalized applied filters. Invalid values return `400 INVALID_QUERY` with a safe message and field; all responses include `Cache-Control: no-store`.
- History/dashboard reads are scoped by the verified session cookie and never accept a session ID from query parameters or headers. Without a valid session cookie they return an empty result and do not create a cookie. Dashboard and history reads recover stale `queued`/`processing` runs for the session using the same 3-minute policy before computing counts.
- Queries project only summary fields from stored analysis JSONB (score value/max and findings count) instead of loading full results or snapshots. Malformed or legacy stored results appear as `unknown`/unreadable rather than inventing scores or finding counts. Search uses escaped `ILIKE` matching with stable `id` tie-breakers; the existing `(session_id, created_at)` index supports the default session-scoped newest-first listing.
- The history UI is URL-driven with a plain GET filter form, accessible labels, loading skeletons, a safe error boundary with retry, no-session/no-reports/filtered-empty/invalid-filter states, semantic pagination links, and responsive layouts. Dashboard and history links appear in the site header and footer.

### Stage 7 hardening and E2E

**Strict CSP and security headers**

- `src/proxy.ts` mints a fresh base64url nonce per request and sets `x-nonce` and the request `Content-Security-Policy` header so Next.js can nonce its framework scripts and generated inline styles. The response carries `Content-Security-Policy` and security headers; `x-nonce` is never echoed in the response. The matcher covers pages, route handlers, and server actions while skipping `_next/static`, `_next/image`, `favicon.ico`, brand assets, `theme-init.js`, `icon.svg`, and prefetch requests.
- Production CSP uses `default-src 'self'`, `script-src 'self' 'nonce-<nonce>' 'strict-dynamic'`, `style-src 'self' 'nonce-<nonce>'`, `img-src 'self' blob: data:`, `font-src 'self'`, `connect-src 'self'`, `manifest-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `frame-ancestors 'none'`. `'unsafe-inline'` and `'unsafe-eval'` are absent in production and test builds; development adds `'unsafe-eval'` only for React debugging.
- Additional headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and `Cross-Origin-Resource-Policy: same-origin`. `Strict-Transport-Security` and `upgrade-insecure-requests` are added only for HTTPS requests (including proxied HTTPS). `X-Powered-By` is disabled in `next.config.ts`.
- The theme bootstrap is the external nonced script `public/theme-init.js`, loaded in the async root layout; inline style attributes were replaced with static chart classes in `src/lib/chart-classes.ts`. Root `not-found.tsx` and `global-error.tsx` keep error states styled under the strict policy. Option B (strict nonce CSP) makes rendered pages dynamic instead of using PPR; the landing page still works without secrets.

**Neon PostgreSQL rate limiting (no Upstash/Redis)**

- Migration `0002_stage7_rate_limits.sql` adds `rate_limit_windows` with primary key `(scope, key_hash, window_start)`, `request_count`, and `expires_at` plus an expiry index. Queries increment a fixed window atomically and cleanup deletes expired rows best-effort on the first hit of each window. Apply it with `pnpm db:migrate`; it is never applied automatically by the app, build, or tests against a non-test database.
- Keys are `HMAC-SHA256(SESSION_SECRET, "${scope}:${identifier}")`, so raw session IDs and IPs are not stored. Trusted forwarding headers (`x-forwarded-for`, `x-real-ip`) are honored only when `VERCEL=1` or `RENDER=true`; local and unknown deployments use one shared `"local"` IP bucket. Session-scoped endpoints fall back to the IP bucket when no valid session cookie exists.
- Policies: `POST /api/analyses` 10/min per IP; `GET /api/analyses` 60/min per session (or IP fallback); `GET /api/analyses/[id]` 120/min per session (or IP fallback); deterministic analysis server action 30/min per session; AI explanations server action 10 per 5 minutes per session. Exceeding a limit returns a safe `429 RATE_LIMITED` JSON response with `Retry-After` and `Cache-Control: no-store`; server actions return an accessible error state.
- Report actions are plain React 19 `useActionState` forms returning serializable `ReportActionState` (no inline `onClick` server-action buttons). Successful deterministic analysis calls `revalidatePath`, so the form may unmount and show the refreshed completed report; failure and rate-limit states remain visible as `role="alert"` messages.

**Playwright full-stack E2E**

- `playwright.config.ts` starts a loopback fake GitHub server on `127.0.0.1:4010` and builds/serves the production app on `127.0.0.1:3100`. E2E sets and blanks all known app env keys (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `GITHUB_TOKEN`, `SESSION_SECRET`, `AI_*`, `VERCEL`, `RENDER`) so `.env.local` cannot leak into tests. The fake GitHub origin is honored only when `E2E_TEST_MODE=1` and `GITHUB_API_BASE_URL` is a loopback `http`/`https` origin with no credentials, path, query, or fragment; otherwise the GitHub client fails closed.
- `tests/e2e/global-setup.ts` runs Drizzle migrations and truncates app tables in the dedicated loopback test database. `E2E_DATABASE_URL` defaults to `postgresql://postgres:postgres@127.0.0.1:5432/repolens_e2e`; the guard requires a loopback host and a database name containing `e2e`. Tests use isolated browser contexts/sessions and run serially (`workers: 1`) against deterministic fixtures.
- Coverage includes landing validation/theme persistence, full submit → progress → report → dashboard → history journey, session isolation, AI-disabled state, deterministic analysis action success/rate-limit, private-repository failure, JSON 429 responses, strict CSP/security headers/nonce rotation/theme script nonce, and no inline `style` elements or CSP console errors.
- Prerequisites: local PostgreSQL with a dedicated `repolens_e2e` database (or any loopback database whose name contains `e2e`) and Playwright Chromium. Install the browser once with `pnpm exec playwright install chromium` (add `--with-deps` on Linux/CI if system libraries are missing), then run `pnpm test:e2e` or `pnpm test:e2e:ui`. GitHub Actions runs a separate `e2e` job with a `postgres:16` service container and Chromium installed. The E2E suite does not call real GitHub, AI, or paid services.

## Project structure

```text
.
├── .github/workflows/ci.yml
├── public/brand/               brand assets
├── src/
│   ├── app/                    routes, layouts, global styles
│   ├── components/
│   │   ├── landing/            hero, features, steps, report preview
│   │   ├── dashboard/          dashboard nav/summary, history list, filters, pagination, states
│   │   ├── layout/             header, footer, theme toggle
│   │   ├── report/             report shell, overview, charts, findings, AI insights
│   │   ├── shared/             brand mark, section headings
│   │   └── ui/                 shadcn/ui primitives
│   ├── hooks/                  client hooks
│   ├── lib/                    shared utilities
│   ├── server/                 backend domain (see README)
│   ├── types/                  shared types
│   └── env.ts                  Zod environment validation
├── tests/                      unit, integration, e2e, fixtures
├── .env.example
├── drizzle.config.ts           Drizzle Kit config (uses unpooled DB URL)
├── eslint.config.mjs
├── next.config.ts
├── prettier.config.mjs
└── tsconfig.json
```

## Roadmap

| Stage | Scope                                                         | Status                                            |
| ----- | ------------------------------------------------------------- | ------------------------------------------------- |
| 0     | Foundation: scaffold, design primitives, tooling, CI          | Complete                                          |
| 1     | Design system, app shell, landing page                        | Complete                                          |
| 2     | GitHub ingestion, archive analysis, persistence, progress API | Complete                                          |
| 3     | Deterministic analysis engine and scoring                     | Complete                                          |
| 4     | AI insights with structured outputs                           | Complete                                          |
| 5     | Report experience                                             | Complete                                          |
| 6     | Dashboard and analysis history                                | Complete                                          |
| 7     | Hardening, rate limiting, E2E tests, deployment               | Implementation complete; rollout pending approval |

## Stage 0 foundation checklist

- [x] Next.js App Router scaffold with TypeScript, Tailwind CSS, and ESLint
- [x] Strict TypeScript options and `@/*` path alias
- [x] Tailwind CSS v4 theme tokens with dark/light variables
- [x] shadcn/ui initialized (Radix, Nova preset) with base components
- [x] Geist Sans and Geist Mono fonts
- [x] Zod environment validation with optional server variables
- [x] Prettier, Tailwind class sorting, EditorConfig
- [x] Branded Stage 0 placeholder page
- [x] CI workflow for format, lint, typecheck, and build
- [x] Backend/frontend folder skeleton
- [x] Initial commit

## Stage 1 frontend checklist

- [x] Dark-by-default theme with saved light/dark toggle and no-flash initialization
- [x] Sticky navigation with mobile menu and theme toggle
- [x] Hero with UI-only repository URL form and validation feedback
- [x] Four feature cards, three-step workflow, and clearly marked demo report preview
- [x] Responsive layouts, subtle motion, focus states, and reduced-motion support
- [x] Footer with product and project links
