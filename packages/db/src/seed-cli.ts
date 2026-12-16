/**
 * Standalone seed runner: `pnpm --filter @opentrove/db db:seed`.
 * Loads the repo-root `.env.local` (Neon-managed) and seeds idempotently.
 */
import { existsSync } from "node:fs";
import { config } from "dotenv";

for (const file of ["../../.env.local", "../../.env", ".env"]) {
  if (existsSync(file)) {
    config({ path: file, override: true });
  }
}

const { getDb } = await import("./client");
const { seedOpenTrove } = await import("./seed");

const database = getDb(process.env.DATABASE_URL);
const result = await seedOpenTrove(database);
console.log(
  `[opentrove] seed complete — users=${result.users} categories=${result.categories} locations=${result.locations} listings=${result.listings} images=${result.listingImages} conversations=${result.conversations} messages=${result.messages} favorites=${result.favorites} reports=${result.reports} transactions=${result.transactions} webhooks=${result.webhooks} auditLogs=${result.auditLogs} announcements=${result.announcements} settings=${result.platformSettings}`,
);
process.exit(0);
