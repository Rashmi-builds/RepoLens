import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local", quiet: true });

const databaseUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
const isGenerateCommand = process.argv.includes("generate");

if (!databaseUrl && !isGenerateCommand) {
  throw new Error(
    "DATABASE_URL_UNPOOLED (or DATABASE_URL) is required for Drizzle Kit. Add it to .env.local.",
  );
}

export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./src/server/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    // `drizzle-kit generate` only diffs the schema and never connects.
    url: databaseUrl ?? "postgresql://placeholder:placeholder@localhost:5432/repolens",
  },
  strict: true,
  verbose: true,
});
