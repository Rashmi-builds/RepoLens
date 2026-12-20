# Server layer

This directory contains backend-only code. Nothing in `src/server` may be imported from Client Components.

## Planned modules

| Folder      | Responsibility                                                                        |
| ----------- | ------------------------------------------------------------------------------------- |
| `github/`   | Octokit client, repository metadata, archive download/extraction, caching             |
| `analysis/` | Deterministic engine: language stats, tech stack, structure, quality, issues, scoring |
| `ai/`       | Provider adapter, prompts, Zod output schemas, context selection                      |
| `db/`       | Drizzle schema, client, queries and migrations support                                |
| `services/` | Orchestration of analysis and history workflows                                       |
| `http/`     | Route-handler helpers, error mapping, request validation, rate limiting               |

## Boundary rules

1. **Adapters at the edges.** GitHub, AI, and database access sit behind small interfaces so tests can inject fakes.
2. **Pure analysis functions.** `analysis/` must not import Next.js, database, or network modules.
3. **No repository execution.** Downloaded archives are parsed as text only; dependencies are never installed and code is never executed.
4. **Secrets stay here.** Server environment variables are read through `src/env.ts` and never exposed to the client.
5. **Versioned snapshots.** Persisted reports record analyzer version, prompt version, and AI model.
