# RepoLens

**AI-powered GitHub repository analyzer.** Paste a public repository URL and get a clear report on its technology stack, code quality, structure, and potential issues.

> **Status:** Stage 3 complete — live GitHub ingestion, bounded archive inspection, Neon/Drizzle persistence, the progress API, and deterministic snapshot analysis with transparent scoring. AI insights arrive in Stage 4. Complete the [Stage 2 local setup](#stage-2-local-setup-neon-free) to run it locally.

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
- Responsive landing page with dark-first theme, saved light mode, and reduced-motion support
- ESLint 9, Prettier, EditorConfig
- Vitest for deterministic engine and service tests
- pnpm, GitHub Actions CI

> **Free-tier only:** RepoLens is a student learning project with a ₹0 budget. Stages 2–3 use Neon's Free plan (no credit card) and anonymous GitHub access by default (60 requests/hour per IP). No paid APIs, paid hosting, or Upstash are required.

> **Bundler note:** scripts use the bundled Webpack (`next dev --webpack`, `next build --webpack`). Next.js 16's Turbopack requires native SWC bindings, which some managed machines block with Application Control policies. `@next/swc-wasm-nodejs` is installed so the WebAssembly SWC fallback is always available.

**Planned for feature stages**

| Area            | Choice                                              |
| --------------- | --------------------------------------------------- |
| Animation       | Motion                                              |
| Charts          | Recharts                                            |
| AI              | Vercel AI SDK + structured Zod outputs              |
| Static analysis | TypeScript compiler API, secretlint, OSV.dev        |
| Rate limiting   | Upstash Redis (in-memory fallback in development)   |
| Testing         | Testing Library, Playwright, MSW (on top of Vitest) |

## Architecture

RepoLens is a single Next.js application with a strict boundary between presentation and backend domain code.

```text
Browser
  │
  ▼
Next.js
  ├── src/app          pages, layouts, route handlers
  ├── src/components   UI, report, dashboard, marketing
  ├── src/server       backend domain (server-only)
  │   ├── github       Octokit, archive fetch/extract
  │   ├── analysis     deterministic engine
  │   ├── ai           prompts, schemas, provider adapter
  │   ├── db           Drizzle schema and queries
  │   ├── services     orchestration
  │   └── http         errors, validation, rate limiting
  └── src/lib          shared client-safe utilities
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

| Script              | Description                                                     |
| ------------------- | --------------------------------------------------------------- |
| `pnpm dev`          | Start the development server                                    |
| `pnpm build`        | Create a production build                                       |
| `pnpm start`        | Serve the production build                                      |
| `pnpm lint`         | Run ESLint                                                      |
| `pnpm typecheck`    | Run `tsc --noEmit`                                              |
| `pnpm test`         | Run Vitest unit and service integration tests                   |
| `pnpm test:watch`   | Run Vitest in watch mode                                        |
| `pnpm format`       | Format the project with Prettier                                |
| `pnpm format:check` | Verify formatting without writing                               |
| `pnpm db:generate`  | Generate a new SQL migration from the Drizzle schema            |
| `pnpm db:migrate`   | Apply pending migrations using `DATABASE_URL_UNPOOLED`          |
| `pnpm db:studio`    | Open Drizzle Studio (optional; uses the same direct connection) |

### Environment variables

Copy `.env.example` to `.env.local` and fill values privately. Build-time validation keeps every variable optional so CI and the static landing page work without secrets; required values are checked when an API request runs. Missing or invalid configuration returns a safe `503 SERVICE_NOT_CONFIGURED` response, and a missing database schema returns `503 DATABASE_NOT_MIGRATED`.

| Variable                   | Stage | Purpose                                                                     |
| -------------------------- | ----- | --------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`      | 0     | Canonical app URL and metadata base (defaults to `http://localhost:3000`)   |
| `DATABASE_URL`             | 2     | Neon **pooled** PostgreSQL connection string used by the app at runtime     |
| `DATABASE_URL_UNPOOLED`    | 2     | Neon **direct** connection string used only by Drizzle migrations/Studio    |
| `GITHUB_TOKEN`             | 2     | Optional read-only public GitHub token; anonymous access is used when blank |
| `SESSION_SECRET`           | 2     | Required 32+ character secret for signing the anonymous session cookie      |
| `AI_PROVIDER`              | 4     | `openai`, `anthropic`, `google`, or `gateway`                               |
| `AI_MODEL`                 | 4     | Model identifier for analysis                                               |
| `AI_API_KEY`               | 4     | AI provider API key                                                         |
| `UPSTASH_REDIS_REST_URL`   | 6/7   | Upstash Redis REST endpoint                                                 |
| `UPSTASH_REDIS_REST_TOKEN` | 6/7   | Upstash Redis REST token                                                    |

Never commit `.env.local` or real credentials. Only `.env.example` is tracked. If a service ever asks for a card or payment, stop and use a free alternative instead (for example, a local PostgreSQL database with the same `pg`/Drizzle code); never enter payment details.

### Stage 2 API and behavior

- `POST /api/analyses` validates `{ "url": "https://github.com/owner/repo" }`, creates a queued report owned by the signed anonymous session cookie, returns `202`, and starts ingestion after the response using Next.js `after()`.
- `GET /api/analyses/[id]` returns only status, stage, safe error, and a compact summary for the polling session. It never returns source contents or snapshot JSON.
- `GET /report/[id]` is a session-scoped report page. It loads the actual repository metadata, stored snapshot file inventory (paths and sizes only), and persisted deterministic analysis result from Neon. It renders language stats, detected stack, project structure, rule-based findings with file-path evidence, and the transparent score. Completed Stage 2 reports that have a snapshot but no stored result show a manual "Run deterministic analysis" action. Source contents never leave the server, and AI insights are not part of Stage 3.
- Anonymous sessions are signed with HMAC-SHA256, stored in an `HttpOnly`/`SameSite=Lax` cookie, `Secure` when `NEXT_PUBLIC_APP_URL` is HTTPS, and expire after 30 days.
- Repositories reported as private are rejected even when a token is configured. Rate-limit responses explain the wait time and mention the optional token without retrying.
- Ingestion runs in the Node.js runtime, inspects tarballs in memory only, rejects traversal/absolute paths and links, skips binaries, lockfiles, minified files, and vendor/build directories, and stores a bounded source snapshot.
- `after()` is best-effort rather than a durable queue (fine for Stage 2 local use). If a queued/processing report stops updating for 3 minutes, the next status poll marks it failed safely so it can be retried.
- Stale-run recovery, small request body limits (`8 KB`), and database timeouts are built in. Missing or invalid configuration maps to `503 SERVICE_NOT_CONFIGURED`, and a missing schema (`42P01`/`42703`) maps to `503 DATABASE_NOT_MIGRATED`. Full rate limiting arrives with Upstash in Stage 6/7.

### Stage 3 deterministic analysis

- The pure engine in `src/server/analysis/` receives only the stored snapshot `tree` and `sourceFiles`. Never request-supplied source. The service layer re-reads `repository_snapshots`, runs the engine, and persists the JSONB result plus `analyzer_version`; `ai_model` and `prompt_version` remain `null`.
- Stack detection uses local static mappings of real manifest contents and config paths. GitHub's `primaryLanguage` is never used as evidence. The Stage 3 manifest allowlist adds `go.mod`, `go.work`, Gradle build/settings files, `gradle.properties`, `*.csproj`, and `Directory.Build.*` files without changing existing extraction filters.
- Project structure summarizes stored tree paths (top-level directories, depth, test and documentation counts, CI/container config, monorepo indicators). Language stats use stored source paths and sizes.
- Quality rules are narrow line/lexical checks with file-path evidence: `js/eval`, `js/debugger`, `js/ts-ignore`, `js/eslint-disable`, `js/console-log`, `quality/todo-marker`, `quality/large-source-file`, `dependencies/wildcard-version`, and `testing/missing-test-script`.
- Scoring is transparent: start at 100, deduct 15 for high findings, 8 for medium, 3 for low, and 0 for info, with a maximum 30-point deduction per rule and every deduction recorded. If no retained source code files exist, `score.value` is `null` with an explicit reason. Findings are capped at 20 per rule and 100 total, and excerpts redact common secret-like tokens.
- Analysis failures are stored as a safe failed result while the completed ingestion report and snapshot are preserved. The report UI distinguishes `completed`, `failed`, and `not_run`, and the manual run action re-checks session ownership and reads only the stored snapshot (no GitHub request). The engine does not run dependency installs, code, or AI models and is not a full security audit.

## Project structure

```text
.
├── .github/workflows/ci.yml
├── public/brand/               brand assets
├── src/
│   ├── app/                    routes, layouts, global styles
│   ├── components/
│   │   ├── landing/            hero, features, steps, report preview
│   │   ├── layout/             header, footer, theme toggle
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

| Stage | Scope                                                         | Status   |
| ----- | ------------------------------------------------------------- | -------- |
| 0     | Foundation: scaffold, design primitives, tooling, CI          | Complete |
| 1     | Design system, app shell, landing page                        | Complete |
| 2     | GitHub ingestion, archive analysis, persistence, progress API | Complete |
| 3     | Deterministic analysis engine and scoring                     | Complete |
| 4     | AI insights with structured outputs                           | Planned  |
| 5     | Report experience                                             | Planned  |
| 6     | Dashboard and analysis history                                | Planned  |
| 7     | Hardening, E2E tests, deployment                              | Planned  |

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
