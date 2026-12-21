/**
 * One-off: compare the 12 prototype listing statuses on dev with the seed.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

for (const file of ["../../../.env.local", "../../../.env"]) {
  if (existsSync(path.resolve(import.meta.dirname, file))) {
    const raw = readFileSync(path.resolve(import.meta.dirname, file), "utf8");
    for (const line of raw.split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (match) process.env[match[1]] = match[2];
    }
    break;
  }
}

import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";

const { sql } = await import("drizzle-orm");

const db = drizzleNeonHttp({ connection: process.env.DATABASE_URL, casing: "snake_case" });
const r = await db.execute(sql`
  select public_id, status from listings
  where public_id in ('AD-4821','AD-4816','AD-4808','AD-4803','AD-4798','AD-4795',
                      'AD-4791','AD-4788','AD-4785','AD-4782','AD-4780','AD-4777')
  order by public_id desc
`);
console.log(r.rows.map((x) => `${x.public_id}=${x.status}`).join(" "));
