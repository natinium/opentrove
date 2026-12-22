/**
 * Dev-branch janitor: removes accumulated test residue and trims the
 * webhook delivery ledger to the deterministic seed set, so local live
 * suites and the seeded admin UI demos converge to a known-good state.
 *
 *  - Deletes every `@opentrove.test` user (cascades listings, sessions,
 *    api keys, conversations, audit rows with that actor, ...).
 *  - Deletes audit rows that point at the deleted listings by publicId
 *    (audit_logs.target_id is a text column, not an FK).
 *  - Deletes non-seed webhooks (cascades their deliveries).
 *  - Trims webhook_deliveries to the eight deterministic seed rows.
 *
 * Idempotent; safe to re-run. Never touches the `production` branch (the
 * env file this script loads points at dev only).
 */
import { inArray, like, notInArray } from "drizzle-orm";
import { getDb } from "../src/client";
import { auditLogs, listings, user as userTable, webhookDeliveries, webhooks } from "../src/schema";
import { seedUuid } from "../src/seed";

async function main(): Promise<void> {
  const db = getDb();

  // 1. Test users (cascades their listings, sessions, keys, audit actor rows).
  const testUsers = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(like(userTable.email, "%@opentrove.test"));
  const testUserIds = testUsers.map((u) => u.id);

  let removedListings = 0;
  if (testUserIds.length > 0) {
    const ownedListings = await db
      .select({ publicId: listings.publicId })
      .from(listings)
      .where(inArray(listings.userId, testUserIds));
    removedListings = ownedListings.length;
    await db.delete(userTable).where(inArray(userTable.id, testUserIds));
    // 2. Audit rows targeting the removed listings (text column, no FK).
    const publicIds = ownedListings.map((l) => l.publicId);
    if (publicIds.length > 0) {
      await db.delete(auditLogs).where(inArray(auditLogs.targetId, publicIds));
    }
  }

  // 3. Non-seed webhooks (cascades their delivery rows).
  const seedWebhookIds = [seedUuid("webhook:WH-101"), seedUuid("webhook:WH-102")];
  const removedWebhooks = await db
    .delete(webhooks)
    .where(notInArray(webhooks.id, seedWebhookIds))
    .returning({ id: webhooks.id });

  // 4. Trim deliveries on the seeded webhooks to the deterministic set.
  const seedDeliveryIds = Array.from({ length: 8 }, (_, i) => {
    const webhook = i < 5 ? "WH-101" : "WH-102";
    const index = i < 5 ? i + 1 : i - 4;
    return seedUuid(`delivery:${webhook}:${index}`);
  });
  const removedDeliveries = await db
    .delete(webhookDeliveries)
    .where(notInArray(webhookDeliveries.id, seedDeliveryIds))
    .returning({ id: webhookDeliveries.id });

  console.log(
    [
      `test users removed: ${testUserIds.length}`,
      `test listings removed (cascade): ${removedListings}`,
      `non-seed webhooks removed: ${removedWebhooks.length}`,
      `non-seed deliveries removed: ${removedDeliveries.length}`,
    ].join(" | "),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("JANITOR FAILED:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
