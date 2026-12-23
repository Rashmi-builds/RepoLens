# Tests

Run all tests with `pnpm test` (or `pnpm test:watch` while developing). Vitest runs in a Node environment with `@/` aliased to `src/` and a small `server-only` stub so server modules can be tested without a framework runtime.

| Folder         | Purpose                                                                                                                                                                                      | Tooling              |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `unit/`        | Pure functions: deterministic analysis rules, stack/structure detection, scoring, source filtering, AI config/schema/context/prompt/validation/provider/state, history query parsing/mapping | Vitest               |
| `integration/` | Service orchestration and API/query tests with mocked database/GitHub/AI adapters, including session-isolation checks                                                                        | Vitest + `vi.mock`   |
| `e2e/`         | Landing, analysis progress, report, and history flows                                                                                                                                        | Playwright (planned) |
| `fixtures/`    | Small reviewable snapshot fixtures and AI insight fixtures                                                                                                                                   | TypeScript           |
| `stubs/`       | Test-only aliases (for example `server-only`)                                                                                                                                                | TypeScript           |

Guidelines:

- Never call the real GitHub, database, or AI APIs from tests. AI provider tests inject fake `fetch` implementations and assert that API keys, raw provider bodies, and source excerpts never appear in errors or stored data.
- Keep fixtures small and derived from realistic manifest/source files.
- Every finding expectation should verify its evidence file path.
- Add a regression test for every bug fixed in the analysis engine.
