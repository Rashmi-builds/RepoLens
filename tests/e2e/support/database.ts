import { randomUUID } from "node:crypto";

import { Client } from "pg";

import { computeRateLimitKeyHash } from "./session";
import { E2E_DATABASE_URL } from "./test-env";

export async function withPgClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

function getWindowStarts(nowMs: number, windowMs: number): Date[] {
  const currentStart = Math.floor(nowMs / windowMs) * windowMs;
  // Seeding the next window too avoids a minute-boundary race between seeding
  // and clicking the server action.
  return [new Date(currentStart), new Date(currentStart + windowMs)];
}

export async function seedRateLimitWindow(input: {
  scope: string;
  identifier: string;
  requestCount: number;
  windowMs?: number;
  nowMs?: number;
}): Promise<void> {
  const windowMs = input.windowMs ?? 60_000;
  const keyHash = computeRateLimitKeyHash(input.scope, input.identifier);
  const windowStarts = getWindowStarts(input.nowMs ?? Date.now(), windowMs);

  await withPgClient(async (client) => {
    for (const windowStart of windowStarts) {
      const expiresAt = new Date(windowStart.getTime() + windowMs);
      await client.query(
        `INSERT INTO rate_limit_windows (scope, key_hash, window_start, request_count, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (scope, key_hash, window_start)
         DO UPDATE SET request_count = EXCLUDED.request_count, expires_at = EXCLUDED.expires_at`,
        [input.scope, keyHash, windowStart, input.requestCount, expiresAt],
      );
    }
  });
}

export async function seedLegacyCompletedReport(sessionId: string): Promise<{
  reportId: string;
  fullName: string;
}> {
  const suffix = randomUUID().slice(0, 8);
  const repositoryName = `legacy-${suffix}`;
  const fullName = `repolens-e2e/${repositoryName}`;
  const githubId = 700_000_000 + Math.floor(Math.random() * 100_000_000);
  const commitSha = randomUUID().replace(/-/g, "").padEnd(40, "0").slice(0, 40);

  const packageJson = `${JSON.stringify(
    {
      name: repositoryName,
      version: "1.0.0",
      scripts: { test: "echo fixture-test" },
    },
    null,
    2,
  )}\n`;
  const legacySource = "export function run(input) {\n  return eval(input);\n}\n";

  const tree = [
    { path: "package.json", size: Buffer.byteLength(packageJson), kind: "source" },
    { path: "src/legacy.js", size: Buffer.byteLength(legacySource), kind: "source" },
  ];
  const sourceFiles = [
    { path: "package.json", size: Buffer.byteLength(packageJson), content: packageJson },
    { path: "src/legacy.js", size: Buffer.byteLength(legacySource), content: legacySource },
  ];
  const totalBytes = Buffer.byteLength(packageJson) + Buffer.byteLength(legacySource);

  return withPgClient(async (client) => {
    await client.query("BEGIN");
    try {
      const repositoryResult = await client.query<{ id: string }>(
        `INSERT INTO repositories
          (github_id, owner, name, full_name, html_url, default_branch, primary_language, license, topics, stars, forks)
         VALUES ($1, 'repolens-e2e', $2, $3, $4, 'main', 'JavaScript', 'MIT', '[]'::jsonb, 3, 1)
         RETURNING id`,
        [githubId, repositoryName, fullName, `https://github.com/${fullName}`],
      );
      const repositoryId = repositoryResult.rows[0]?.id;
      if (!repositoryId) throw new Error("Seeded repository was not returned.");

      const snapshotResult = await client.query<{ id: string }>(
        `INSERT INTO repository_snapshots
          (repository_id, commit_sha, tree, source_files, file_count, source_file_count, retained_bytes, archive_bytes, tree_truncated)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, false)
         RETURNING id`,
        [
          repositoryId,
          commitSha,
          JSON.stringify(tree),
          JSON.stringify(sourceFiles),
          tree.length,
          sourceFiles.length,
          totalBytes,
          totalBytes + 128,
        ],
      );
      const snapshotId = snapshotResult.rows[0]?.id;
      if (!snapshotId) throw new Error("Seeded snapshot was not returned.");

      const reportResult = await client.query<{ id: string }>(
        `INSERT INTO analysis_reports
          (repository_id, snapshot_id, repository_owner, repository_name, session_id, status, stage, completed_at)
         VALUES ($1, $2, 'repolens-e2e', $3, $4, 'completed', 'completed', NOW())
         RETURNING id`,
        [repositoryId, snapshotId, repositoryName, sessionId],
      );
      const reportId = reportResult.rows[0]?.id;
      if (!reportId) throw new Error("Seeded report was not returned.");

      await client.query("COMMIT");
      return { reportId, fullName };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}
