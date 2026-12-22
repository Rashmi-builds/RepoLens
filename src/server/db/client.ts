import "server-only";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { requireDatabaseUrl } from "@/env";

import * as schema from "./schema";

type Database = NodePgDatabase<typeof schema>;

type DatabaseGlobal = typeof globalThis & {
  __repolensDb?: {
    pool: Pool;
    db: Database;
  };
};

const databaseGlobal = globalThis as DatabaseGlobal;

/**
 * Returns a lazy, hot-reload-safe Drizzle client. Creating the pool only when
 * a query runs keeps `next build` and the static landing page free of secrets.
 */
export function getDb(): Database {
  if (!databaseGlobal.__repolensDb) {
    const pool = new Pool({
      connectionString: requireDatabaseUrl(),
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      allowExitOnIdle: true,
    });

    pool.on("error", (error) => {
      console.error("[db] idle PostgreSQL client error", error.name);
    });

    databaseGlobal.__repolensDb = {
      pool,
      db: drizzle(pool, { schema }),
    };
  }

  return databaseGlobal.__repolensDb.db;
}
