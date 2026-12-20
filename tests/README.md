# Tests

Testing is introduced as the corresponding stages are implemented.

| Folder         | Purpose                                                                                           | Planned tooling |
| -------------- | ------------------------------------------------------------------------------------------------- | --------------- |
| `unit/`        | Pure functions: URL parsing, tech detection, scoring, tree building, secret redaction, AI schemas | Vitest          |
| `integration/` | Analysis pipeline with mocked GitHub/AI adapters and recorded fixtures                            | Vitest + MSW    |
| `e2e/`         | Landing, analysis progress, report, and history flows                                             | Playwright      |
| `fixtures/`    | Small recorded repository manifests and analysis snapshots                                        | JSON/TS         |

Guidelines:

- Never call the real GitHub or AI APIs from tests.
- Keep fixtures small and reviewable.
- Add a regression test for every bug fixed in the analysis engine.
