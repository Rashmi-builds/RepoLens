import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

import { E2E_DATABASE_URL } from "./support/test-env";

export default async function globalSetup(): Promise<void> {
  const pool = new Pool({
    connectionString: E2E_DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5_000,
  });

  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.resolve(process.cwd(), "src/server/db/migrations"),
    });

    // Each E2E run starts from a clean, dedicated test database. The guard in
    // test-env.ts only permits loopback databases whose name contains "e2e".
    await pool.query(
      "TRUNCATE TABLE rate_limit_windows, analysis_reports, repository_snapshots, repositories RESTART IDENTITY CASCADE",
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(
      `E2E global setup failed. Start local PostgreSQL (or use the CI service) and verify E2E_DATABASE_URL. ${message}`,
    );
    throw error;
  } finally {
    await pool.end();
  }
}
