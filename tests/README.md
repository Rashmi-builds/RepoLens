# Tests

Run all tests with `pnpm test` (or `pnpm test:watch` while developing). Vitest runs in a Node environment with `@/` aliased to `src/` and a small `server-only` stub so server modules can be tested without a framework runtime.

| Folder         | Purpose                                                                                                                                                                                                                            | Tooling                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `unit/`        | Pure functions: deterministic analysis rules, stack/structure detection, scoring, source filtering, AI config/schema/context/prompt/validation/provider/state, history query parsing/mapping, security headers, rate-limit helpers | Vitest                  |
| `integration/` | Service orchestration, API/query tests, and report-action tests with mocked database/GitHub/AI adapters, including session-isolation and rate-limit checks                                                                         | Vitest + `vi.mock`      |
| `e2e/`         | Full-stack Playwright flows: landing/theme, ingestion progress, report, history, isolation, server actions, rate limiting, and CSP/security headers                                                                                | Playwright + PostgreSQL |
| `fixtures/`    | Small reviewable snapshot fixtures and AI insight fixtures                                                                                                                                                                         | TypeScript              |
| `stubs/`       | Test-only aliases (for example `server-only`)                                                                                                                                                                                      | TypeScript              |

## Full-stack E2E tests

`pnpm test:e2e` (and `pnpm test:e2e:ui`) run Playwright against a production Next.js build on `127.0.0.1:3100`, a loopback fake GitHub server on `127.0.0.1:4010`, and a dedicated loopback PostgreSQL database. `playwright.config.ts` explicitly sets or blanks all known app environment variables so a local `.env.local` cannot supply values to E2E processes.

Prerequisites:

- PostgreSQL reachable on loopback with a dedicated database whose name contains `e2e`. `E2E_DATABASE_URL` defaults to `postgresql://postgres:postgres@127.0.0.1:5432/repolens_e2e`; the URL guard rejects non-loopback hosts and database names without `e2e`.
- Playwright Chromium installed with `pnpm exec playwright install chromium` (use `--with-deps chromium` on Linux/CI if system libraries are missing).

`tests/e2e/global-setup.ts` applies Drizzle migrations and truncates app tables before each run. `tests/e2e/support/` holds the explicit test environment, loopback fake GitHub fixture server (enabled only when `E2E_TEST_MODE=1`), signed test-session helper, database seeding helpers, and the production build/start wrapper. Specs run serially with isolated browser contexts and sessions.

CI includes a separate `e2e` job with a `postgres:16` service container, installs Chromium with system dependencies, and runs `pnpm test:e2e`.

Guidelines:

- Never call the real GitHub, database, AI, or paid services from tests. AI provider tests inject fake `fetch` implementations and assert that API keys, raw provider bodies, and source excerpts never appear in errors or stored data. E2E uses only the loopback fake GitHub server and loopback test database.
- Keep fixtures small and derived from realistic manifest/source files.
- Every finding expectation should verify its evidence file path.
- Add a regression test for every bug fixed in the analysis engine or security/rate-limit behavior.
- Never commit `.env.local` or real secrets; E2E uses fixed non-secret test values.
