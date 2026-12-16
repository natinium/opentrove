/**
 * drizzle-kit configuration. Migrations always run over the unpooled
 * direct connection so DDL never deadlocks behind the Neon pooler.
 */
import { existsSync } from "node:fs";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Workspace convention: Neon-managed secrets live in the repo root
// `.env.local`; a plain `.env` is loaded as a fallback. Later files do not
// override already-loaded variables.
for (const file of ["../../.env.local", "../../.env", ".env"]) {
  if (existsSync(file)) {
    config({ path: file, override: true });
  }
}

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
  dbCredentials: {
    url,
  },
});
