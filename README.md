# RepoLens

**AI-powered GitHub repository analyzer.** Paste a public repository URL and get a clear report on its technology stack, code quality, structure, and potential issues.

> **Status:** Stage 1 — Frontend landing page complete. Repository analysis begins in Stage 2.

## Tech stack

**Current frontend**

- [Next.js 16](https://nextjs.org) (App Router, Server Components) + React 19
- TypeScript in strict mode (`noUncheckedIndexedAccess`, `noImplicitOverride`)
- [Tailwind CSS v4](https://tailwindcss.com) with CSS-first theme tokens and PostCSS
- [shadcn/ui](https://ui.shadcn.com) (Radix primitives, Nova preset, neutral palette) + Lucide icons
- [Zod](https://zod.dev) environment validation
- Responsive landing page with dark-first theme, saved light mode, and reduced-motion support
- ESLint 9, Prettier, EditorConfig
- pnpm, GitHub Actions CI

> **Bundler note:** scripts use the bundled Webpack (`next dev --webpack`, `next build --webpack`). Next.js 16's Turbopack requires native SWC bindings, which some managed machines block with Application Control policies. `@next/swc-wasm-nodejs` is installed so the WebAssembly SWC fallback is always available.

**Planned for feature stages**

| Area            | Choice                                            |
| --------------- | ------------------------------------------------- |
| Animation       | Motion                                            |
| Charts          | Recharts                                          |
| Database        | PostgreSQL (Neon) + Drizzle ORM                   |
| GitHub data     | Octokit + repository tarball                      |
| AI              | Vercel AI SDK + structured Zod outputs            |
| Static analysis | TypeScript compiler API, secretlint, OSV.dev      |
| Rate limiting   | Upstash Redis (in-memory fallback in development) |
| Testing         | Vitest, Testing Library, Playwright, MSW          |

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
cp .env.example .env.local   # optional during Stage 1
pnpm dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`. If PowerShell blocks `.ps1` shims, invoke `pnpm.cmd` instead of `pnpm`.

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Script              | Description                       |
| ------------------- | --------------------------------- |
| `pnpm dev`          | Start the development server      |
| `pnpm build`        | Create a production build         |
| `pnpm start`        | Serve the production build        |
| `pnpm lint`         | Run ESLint                        |
| `pnpm typecheck`    | Run `tsc --noEmit`                |
| `pnpm format`       | Format the project with Prettier  |
| `pnpm format:check` | Verify formatting without writing |

### Environment variables

Copy `.env.example` to `.env.local` when a stage needs credentials. All server variables are optional during Stage 1 so builds and the landing page work without secrets.

| Variable                   | Stage | Purpose                                                                   |
| -------------------------- | ----- | ------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`      | 0     | Canonical app URL and metadata base (defaults to `http://localhost:3000`) |
| `DATABASE_URL`             | 2     | Neon PostgreSQL connection string                                         |
| `GITHUB_TOKEN`             | 2     | GitHub token with read access to public repositories                      |
| `AI_PROVIDER`              | 4     | `openai`, `anthropic`, `google`, or `gateway`                             |
| `AI_MODEL`                 | 4     | Model identifier for analysis                                             |
| `AI_API_KEY`               | 4     | AI provider API key                                                       |
| `SESSION_SECRET`           | 2     | Anonymous session cookie signing secret (32+ characters)                  |
| `UPSTASH_REDIS_REST_URL`   | 6/7   | Upstash Redis REST endpoint                                               |
| `UPSTASH_REDIS_REST_TOKEN` | 6/7   | Upstash Redis REST token                                                  |

Never commit `.env.local` or real credentials. Only `.env.example` is tracked.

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
| 2     | GitHub ingestion, archive analysis, persistence, progress API | Planned  |
| 3     | Deterministic analysis engine and scoring                     | Planned  |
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
