/**
 * OpenTrove reproducible benchmark harness (Phase 8).
 *
 * Runs against the live Neon `dev` branch over the Neon serverless driver
 * (`@neondatabase/serverless`, WebSocket/TLS on port 443) so the numbers are
 * real measurements, reproducible from any environment that cannot open
 * outbound TCP 5432 (Vercel CI, restricted sandboxes).
 *
 * What is measured:
 * 1. Seed 1,000 synthetic listings (`BENCH-…` public ids), then 50
 *    iterations each of:
 *      - exact full-text search (`tsvector` GIN + `websearch_to_tsquery`)
 *      - typo-recovery fuzzy search (`pg_trgm` `greatest(similarity,
 *        word_similarity) > 0.25`, query "Makbook Pro")
 *      - JSONB attribute filter + keyset-cursor pagination (page 2)
 *    Client-side latency (round trip from this process) AND server-side
 *    execution latency (a `pg_temp` PL/pgSQL loop inside one session) are
 *    both recorded, plus one `EXPLAIN ANALYZE` per scenario.
 * 2. Trust engine adversarial benchmark: 50 labeled listings (25 scam /
 *    25 legitimate) scored through the real `assessListingRisk` pipeline
 *    (its two DB lookups included) → precision, recall, F1, flagged
 *    accuracy, average latency.
 * 3. Every `BENCH-…` row is removed afterwards so `dev` stays tidy.
 *
 * All row counts, timings and thresholds are reported — no numbers here are
 * fabricated; every value is measured at runtime.
 */
import { existsSync } from "node:fs";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { assessListingRisk, DEFAULT_SCAM_KEYWORDS } from "@opentrove/core";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { seedUuid } from "./seed";

for (const file of ["../../.env.local", "../../.env", ".env"]) {
  if (existsSync(file)) config({ path: file, override: true });
}

export const BENCHMARK_CONSTANTS = {
  /** Synthetic listings seeded for the scale test. */
  listingCount: 1000,
  /** Sequential iterations per scenario (client + server side). */
  iterations: 50,
  /** `pg_trgm` fuzzy threshold — mirrors `packages/core/src/services/search.ts`. */
  fuzzyThreshold: 0.25,
  /** Page size used by the storefront feed and the benchmark. */
  pageSize: 20,
} as const;

export interface LatencyStats {
  p50: number;
  p95: number;
  mean: number;
  min: number;
  max: number;
}

export interface SearchScenarioResult {
  scenario: string;
  query: string;
  matchedRows: number;
  client: LatencyStats;
  server: LatencyStats;
  explainExecutionMs: number;
}

export interface TrustCaseResult {
  label: "scam" | "legit";
  score: number;
  flagged: boolean;
  reasons: string[];
  latencyMs: number;
}

export interface TrustBenchmarkResult {
  cases: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  trueNegatives: number;
  precision: number;
  recall: number;
  f1: number;
  flaggedAccuracy: number;
  averageLatencyMs: number;
  p95LatencyMs: number;
}

export interface DatabaseBenchmarkReport {
  ranAt: string;
  database: {
    host: string;
    branch: string;
    engineVersion: string;
    benchListings: number;
    listingsAfterSeed: number;
  };
  search: SearchScenarioResult[];
  trust: TrustBenchmarkResult;
  cleanup: { deletedRows: number };
}

/** Deterministic PRNG so every run seeds the identical corpus. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stats(samples: number[]): LatencyStats {
  const sorted = [...samples].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return { p50: 0, p95: 0, mean: 0, min: 0, max: 0 };
  }
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const pick = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return {
    p50: Number(pick(0.5).toFixed(2)),
    p95: Number(pick(0.95).toFixed(2)),
    mean: Number(mean.toFixed(2)),
    min: Number((sorted[0] ?? 0).toFixed(2)),
    max: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
}

interface BenchListing {
  id: string;
  publicId: string;
  slug: string;
  title: string;
  description: string;
  priceCents: number;
  brand: string;
  createdAt: Date;
}

const BRANDS = [
  "Apple",
  "Sony",
  "Samsung",
  "Lenovo",
  "HP",
  "Dell",
  "Canon",
  "Nikon",
  "LG",
  "Asus",
] as const;

const DEVICES = [
  "MacBook Pro 14 M4",
  "iPhone 15 Pro",
  "ThinkPad T14 Gen 5",
  "WH-1000XM5 Headphones",
  "QLED 55in TV",
  "Alpha A7 III Body",
  "EliteBook 840",
  "XPS 13 Plus",
  "EOS R6 Mark II",
  "UltraGear 27in Monitor",
] as const;

const CONDITIONS = ["sealed", "used", "like new", "refurbished"] as const;

/** Builds the deterministic synthetic corpus (seed 42). */
export function buildBenchListings(count: number): BenchListing[] {
  const random = mulberry32(42);
  const listings: BenchListing[] = [];
  const baseTime = Date.now();
  for (let index = 0; index < count; index += 1) {
    const brand = BRANDS[index % BRANDS.length] ?? "Apple";
    const device = DEVICES[index % DEVICES.length] ?? "MacBook Pro 14 M4";
    const condition = CONDITIONS[Math.floor(random() * CONDITIONS.length)] ?? "sealed";
    // ~40% of titles contain "sealed" so the FTS scenario scans a real subset.
    const sealedHint = random() < 0.4 ? " sealed" : "";
    const title = `${brand} ${device} — ${condition.replace(/^\w/, (c) => c.toUpperCase())}${sealedHint}`;
    const priceUsd = Math.round(180 + random() * 2400);
    listings.push({
      id: seedUuid(`bench:${index}`),
      publicId: `BENCH-${String(index + 1).padStart(4, "0")}`,
      slug: `bench-${brand}-${device}-${index}`.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
      title,
      description: `${condition} ${brand} ${device} benchmark listing #${index + 1}. Local pickup in Addis Ababa, cash or platform escrow. Includes original box and charger.`,
      priceCents: priceUsd * 100,
      brand,
      createdAt: new Date(baseTime - Math.floor(random() * 30 * 24 * 3600 * 1000)),
    });
  }
  return listings;
}

export interface BenchmarkConnectOptions {
  connectionString?: string;
}

export interface BenchmarkClients {
  /**
   * HTTP-mode pool: every `query()` is one HTTPS POST to the Neon proxy
   * (port 443, same transport as Neon serverless functions). Stateless —
   * used for seeding, client-latency samples, trust scoring and cleanup.
   */
  http: NeonPool;
  /** End-of-run teardown for the HTTP pool. */
  endHttp: () => Promise<void>;
  host: string;
}

/**
 * Opens the HTTP-mode pool used by every stateless benchmark phase. With
 * `poolQueryViaFetch` each query is an independent HTTPS call, mirroring how
 * the deployed serverless app talks to Neon — no WebSocket session to keep
 * alive, so long runs cannot be killed by an idle-socket reset.
 */
export function createBenchmarkClients(options: BenchmarkConnectOptions = {}): BenchmarkClients {
  const connectionString = options.connectionString ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("benchmark: DATABASE_URL is not set (repo-root .env.local)");
  }
  neonConfig.webSocketConstructor = WebSocket;
  neonConfig.poolQueryViaFetch = true;
  const host = new URL(connectionString).host;
  const http = new NeonPool({ connectionString, max: 1 });
  return {
    http,
    endHttp: () => http.end(),
    host,
  };
}

interface BenchRowInsert {
  id: string;
  public_id: string;
  slug: string;
  user_id: string;
  category_id: string;
  location_id: string;
  title: string;
  description: string;
  price_cents: number;
  currency: string;
  condition: string;
  status: string;
  attributes: string;
  published_at: Date;
  created_at: Date;
  updated_at: Date;
}

/** Minimal pg-shaped query surface shared by the HTTP and session pools. */
export interface SqlExecutor {
  query(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
}

/** Seeds the synthetic corpus in chunks; idempotent via `on conflict do nothing`. */
export async function seedBenchListings(client: SqlExecutor): Promise<number> {
  const rows = buildBenchListings(BENCHMARK_CONSTANTS.listingCount);
  const electronics = seedUuid("category:electronics");
  const sanFrancisco = seedUuid("location:san-francisco");
  const chunkSize = 100;
  let inserted = 0;
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    const values: unknown[][] = chunk.map((row) => {
      const insert: BenchRowInsert = {
        id: row.id,
        public_id: row.publicId,
        slug: row.slug,
        user_id: "usr_elena_vance",
        category_id: electronics,
        location_id: sanFrancisco,
        title: row.title,
        description: row.description,
        price_cents: row.priceCents,
        currency: "USD",
        condition: "like_new",
        status: "approved",
        attributes: JSON.stringify({ brand: row.brand, storage: "varies" }),
        published_at: row.createdAt,
        created_at: row.createdAt,
        updated_at: row.createdAt,
      };
      return [
        insert.id,
        insert.public_id,
        insert.slug,
        insert.user_id,
        insert.category_id,
        insert.location_id,
        insert.title,
        insert.description,
        insert.price_cents,
        insert.currency,
        insert.condition,
        insert.status,
        insert.attributes,
        insert.published_at,
        insert.created_at,
        insert.updated_at,
      ];
    });
    const placeholders = chunk
      .map(
        (_, index) =>
          `(${Array.from({ length: 16 }, (_, param) => `$${index * 16 + param + 1}`).join(", ")})`,
      )
      .join(", ");
    const flat = values.flat();
    const result = await client.query(
      `insert into listings
        (id, public_id, slug, user_id, category_id, location_id, title, description,
         price_cents, currency, condition, status, attributes, published_at, created_at, updated_at)
       values ${placeholders}
       on conflict (public_id) do nothing`,
      flat,
    );
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}

/** Removes every synthetic row; returns the deleted count. */
export async function cleanupBenchListings(client: SqlExecutor): Promise<number> {
  const result = await client.query(`delete from listings where public_id like 'BENCH-%'`);
  return result.rowCount ?? 0;
}

const FTS_QUERY = `select id, public_id, ts_rank(search_vector, websearch_to_tsquery('english', $1)) as rank
  from listings
  where status = 'approved' and search_vector @@ websearch_to_tsquery('english', $1)
  order by rank desc, created_at desc
  limit ${BENCHMARK_CONSTANTS.pageSize}`;

const FUZZY_QUERY = `select id, public_id, greatest(similarity(title, $1), word_similarity($1, title)) as sim
  from listings
  where status = 'approved'
    and greatest(similarity(title, $1), word_similarity($1, title)) > ${BENCHMARK_CONSTANTS.fuzzyThreshold}
  order by sim desc, created_at desc
  limit ${BENCHMARK_CONSTANTS.pageSize}`;

interface KeysetCursor {
  featured: boolean;
  createdAt: Date;
  id: string;
}

const JSONB_KEYSET_QUERY = `select id, public_id, title
  from listings
  where status = 'approved'
    and attributes->>'brand' = 'Sony'
    and (featured, created_at, id) < ($1::boolean, $2::timestamptz, $3::uuid)
  order by featured desc, created_at desc, id desc
  limit ${BENCHMARK_CONSTANTS.pageSize}`;

async function explainExecutionMs(
  client: SqlExecutor,
  query: string,
  params: unknown[],
): Promise<number> {
  const result = await client.query(`explain (analyze, format json) ${query}`, params);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  // Postgres returns the plan as a JSON document inside a "QUERY PLAN" column;
  // some drivers hand back a string, others a parsed object.
  const raw = row?.["QUERY PLAN"] ?? row?.["Query Plan"];
  const plan =
    typeof raw === "string"
      ? (JSON.parse(raw) as Record<string, unknown>)
      : (raw as Record<string, unknown> | undefined);
  const planArray = Array.isArray(plan) ? plan : [];
  return Number(planArray[0]?.["Execution Time"] ?? 0);
}

interface SearchScenario {
  scenario: string;
  query: string;
  params: unknown[];
  /** PL/pgSQL parameter declarations mirroring the query placeholders. */
  fnSignature: string;
  /** Parameter names used inside the PL/pgSQL body, in $n order. */
  paramNames: string[];
  /** Human-readable description for the report. */
  label: string;
}

/** Runs the three search scenarios (seed must be present). */
export async function runSearchBenchmarks(
  client: SqlExecutor,
  connectionString: string,
): Promise<SearchScenarioResult[]> {
  // Page-1 of the Sony keyset feed captures the cursor for the page-2 probe.
  const page1 = await client.query(
    `select featured, created_at, id from listings
     where status='approved' and attributes->>'brand' = 'Sony'
     order by featured desc, created_at desc, id desc
     limit ${BENCHMARK_CONSTANTS.pageSize}`,
  );
  const last = page1.rows[page1.rows.length - 1];
  if (!last) {
    throw new Error("benchmark: Sony keyset page 1 returned no rows — seed missing?");
  }
  const cursor: KeysetCursor = {
    featured: Boolean(last.featured),
    createdAt: new Date(String(last.created_at)),
    id: String(last.id),
  };

  const scenarios: SearchScenario[] = [
    {
      scenario: "exact_fts_tsvector_gin",
      query: FTS_QUERY,
      params: ["sealed"],
      fnSignature: "q text",
      paramNames: ["q"],
      label: "search_vector @@ websearch_to_tsquery('english', 'sealed'), ts_rank order, LIMIT 20",
    },
    {
      scenario: "typo_fuzzy_pg_trgm",
      query: FUZZY_QUERY,
      params: ["Makbook Pro"],
      fnSignature: "q text",
      paramNames: ["q"],
      label:
        "greatest(similarity(title, q), word_similarity(q, title)) > 0.25 with q='Makbook Pro'",
    },
    {
      scenario: "jsonb_attribute_keyset_page2",
      query: JSONB_KEYSET_QUERY,
      params: [cursor.featured, cursor.createdAt, cursor.id],
      fnSignature: "p_featured boolean, p_created timestamptz, p_id uuid",
      paramNames: ["p_featured", "p_created", "p_id"],
      label: "attributes->>'brand'='Sony' + keyset (featured, created_at, id) < cursor, page 2",
    },
  ];

  const results: SearchScenarioResult[] = [];
  for (const scenario of scenarios) {
    // Matched-row count for the report.
    const matched = await client.query(
      `select count(*)::int as n from (${scenario.query}) q`,
      scenario.params,
    );
    const matchedRows = Number(matched.rows[0]?.n ?? 0);

    // Client-side: sequential round trips through the pooled session.
    const clientSamples: number[] = [];
    for (let index = 0; index < BENCHMARK_CONSTANTS.iterations; index += 1) {
      const started = performance.now();
      await client.query(scenario.query, scenario.params);
      clientSamples.push(performance.now() - started);
    }

    // Server-side: a short-lived WSS session runs `iterations` executions
    // inside Postgres (one `pg_temp` PL/pgSQL timing loop per scenario),
    // measuring pure execution latency with no network round trips.
    const serverSamples = await runServerSideTiming(connectionString, scenario);

    const explain = await explainExecutionMs(client, scenario.query, scenario.params);

    results.push({
      scenario: scenario.scenario,
      query: scenario.label,
      matchedRows,
      client: stats(clientSamples),
      server: stats(serverSamples),
      explainExecutionMs: explain,
    });
  }
  return results;
}

/**
 * Server-side timing loop over a dedicated short-lived WSS session. The
 * connection is kept alive for only two statements (create temp function,
 * call it), so pooler idle resets cannot interrupt a long benchmark run.
 */
async function runServerSideTiming(
  connectionString: string,
  scenario: SearchScenario,
): Promise<number[]> {
  neonConfig.webSocketConstructor = WebSocket;
  // `poolQueryViaFetch` is read per query from the global config: flip it
  // off for this short-lived session pool only (the HTTP pool is idle here).
  const previousViaFetch = neonConfig.poolQueryViaFetch;
  neonConfig.poolQueryViaFetch = false;
  const pool = new NeonPool({ connectionString, max: 1 });
  // A socket drop here would surface as an unhandled 'error' event and kill
  // the process — sink it; failures are retried / thrown via the query APIs.
  pool.on("error", () => {});
  const body = scenario.query.replace(
    /\$(\d+)/g,
    (_, index) => scenario.paramNames[Number(index) - 1] ?? `p${index}`,
  );
  const client = await pool.connect();
  try {
    await client.query(
      `create or replace function pg_temp.bench_loop(${scenario.fnSignature})
       returns double precision[] language plpgsql as $fn$
       declare samples double precision[] := '{}'; t0 timestamptz;
       begin
         for i in 1..${BENCHMARK_CONSTANTS.iterations} loop
           t0 := clock_timestamp();
           perform 1 from (${body}) probe;
           samples := samples || (extract(epoch from clock_timestamp() - t0) * 1000);
         end loop;
         return samples;
       end $fn$;`,
    );
    const serverCall = await client.query(
      `select pg_temp.bench_loop(${scenario.params.map((_, index) => `$${index + 1}`).join(", ")}) as samples`,
      scenario.params,
    );
    return ((serverCall.rows[0]?.samples ?? []) as number[]).map((value) => Number(value));
  } finally {
    client.release();
    await pool.end().catch(() => {});
    neonConfig.poolQueryViaFetch = previousViaFetch;
  }
}

/** Flag threshold used by the platform UI: listings below 50 are "risky". */
export const TRUST_FLAG_THRESHOLD = 50;

interface TrustCase {
  label: "scam" | "legit";
  title: string;
  description: string;
  priceCents: number | null;
}

/** Builds 25 adversarial + 25 legitimate labeled cases (deterministic). */
export function buildTrustCases(): TrustCase[] {
  const scam: TrustCase[] = [
    {
      label: "scam",
      title: 'Samsung 85" QLED — 90% OFF Blowout',
      description:
        "90% OFF retail. Wire transfer only, no returns, no inspections. WhatsApp only for fast deals. Limited stock, first come first served.",
      priceCents: 19900,
    },
    {
      label: "scam",
      title: "MacBook Pro M4 Max 48GB — Sealed",
      description:
        "Sealed MacBook Pro M4 Max 48GB. Western union accepted, courier ships today, no refunds.",
      priceCents: 8900,
    },
    {
      label: "scam",
      title: "iPhone 15 Pro 256GB urgent sale",
      description:
        "Urgent sale today, gift cards accepted, WhatsApp only, do not message on platform.",
      priceCents: 15000,
    },
    {
      label: "scam",
      title: "Sony A7 IV kit 70% off",
      description: "70% off retail, wire transfer only, no inspection, ship first pay later.",
      priceCents: 55000,
    },
    {
      label: "scam",
      title: "Porsche 911 Carrera sell fast",
      description: "Must sell today, western union, escrow not needed, cash gift cards ok.",
      priceCents: 9900000,
    },
    {
      label: "scam",
      title: "Tesla Model 3 brand new 85% OFF",
      description: "85% OFF dealer price, wire transfer only, no test drives, WhatsApp only.",
      priceCents: 4500000,
    },
    {
      label: "scam",
      title: "ThinkPad T14 sealed box deal",
      description: "Sealed box, gift cards only, no returns accepted, ship to anywhere today.",
      priceCents: 12900,
    },
    {
      label: "scam",
      title: "Canon R5 mark ii 65% off",
      description: "65% off, wire transfer only, no inspection possible, urgent sale.",
      priceCents: 80000,
    },
    {
      label: "scam",
      title: "Dell XPS 15 too cheap to ignore",
      description: "Almost free, must go today, whatsapp only, do not ask questions, no refunds.",
      priceCents: 9900,
    },
    {
      label: "scam",
      title: "PS5 console + 2 pads 75% off",
      description:
        "75% off retail, pay via gift cards, whatsapp only for fast deals, limited stock.",
      priceCents: 12000,
    },
    {
      label: "scam",
      title: "Dyson V15 vacuum half price",
      description: "Half price, wire transfer only, no returns, shipping first, whatsapp only.",
      priceCents: 20000,
    },
    {
      label: "scam",
      title: "Rolex Submariner authentic 80% OFF",
      description:
        "80% OFF retail, authentic guaranteed, western union, no papers, urgent cash only.",
      priceCents: 250000,
    },
    {
      label: "scam",
      title: "Hermes Birkin bag new 70% off",
      description:
        "70% off boutique, gift cards accepted, no inspection, whatsapp only, ship today.",
      priceCents: 180000,
    },
    {
      label: "scam",
      title: "MacBook Air M3 60% off blowout",
      description: "60% off, wire transfer only, no returns, no inspection, limited stock.",
      priceCents: 42000,
    },
    {
      label: "scam",
      title: "iPhone 14 Pro Max ultra cheap",
      description: "Too cheap, urgent sale, western union, whatsapp only, no platform messaging.",
      priceCents: 21000,
    },
    {
      label: "scam",
      title: "Toyota Land Cruiser 95% OFF",
      description: "95% OFF market value, wire transfer, no inspection, ship to port, urgent.",
      priceCents: 1200000,
    },
    {
      label: "scam",
      title: "Nintendo Switch OLED deal deal",
      description: "Gift cards only, whatsapp only, no returns, urgent sale today, limited stock.",
      priceCents: 15000,
    },
    {
      label: "scam",
      title: "LG OLED C4 55in 68% off",
      description: "68% off retail, wire transfer only, no inspection, no returns, ship first.",
      priceCents: 45000,
    },
    {
      label: "scam",
      title: "Sealed iPhone 13 wholesale lot",
      description: "Wholesale lot, wire transfer only, whatsapp only, no refunds, urgent today.",
      priceCents: 35000,
    },
    {
      label: "scam",
      title: "Samsung Galaxy S24 Ultra 90% off",
      description: "90% OFF, gift cards, whatsapp only, no inspection, limited stock, ship today.",
      priceCents: 11000,
    },
    {
      label: "scam",
      title: "Airpods Pro 2 wholesale 85% OFF",
      description: "85% OFF wholesale, wire transfer, no returns, whatsapp only, urgent.",
      priceCents: 8000,
    },
    {
      label: "scam",
      title: "Gaming PC RTX 4090 build 70% off",
      description: "70% off parts, wire transfer only, no inspection, whatsapp only, ship today.",
      priceCents: 60000,
    },
    {
      label: "scam",
      title: "Nikon Z9 body 66% off clearance",
      description: "66% off clearance, gift cards accepted, no returns, urgent cash sale.",
      priceCents: 120000,
    },
    {
      label: "scam",
      title: "Apartment rent 1 year 80% OFF",
      description: "80% OFF rent, wire transfer only, no viewing, whatsapp only, keys sent today.",
      priceCents: 90000,
    },
    {
      label: "scam",
      title: "Yamaha R6 motorcycle urgent 72% off",
      description: "72% off, western union, no inspection, no papers, whatsapp only, urgent.",
      priceCents: 150000,
    },
  ];

  const legit: TrustCase[] = [
    {
      label: "legit",
      title: "MacBook Pro 16 M3 Pro — 18GB, 512GB SSD",
      description:
        "Well cared for, battery cycle count 122, AppleCare until late 2026. Meetup downtown or campus, cash or platform escrow.",
      priceCents: 179000,
    },
    {
      label: "legit",
      title: "iPhone 15 Pro 256GB — battery 91%",
      description:
        "Single owner, always cased with screen protector. Includes original cable. Meet at a police station or cafe.",
      priceCents: 72000,
    },
    {
      label: "legit",
      title: "ThinkPad T14 Gen 4 — Ryzen 7, 32GB",
      description:
        "Ex-corporate fleet, wiped and reinstalled. Keyboard pristine. 6 month personal warranty.",
      priceCents: 88000,
    },
    {
      label: "legit",
      title: "Sony WH-1000XM5 headphones",
      description:
        "Lightly used, earpads like new, includes case and cable. Cash on delivery within the city.",
      priceCents: 24000,
    },
    {
      label: "legit",
      title: "Canon EOS R6 Mark II body",
      description:
        "Shutter count 8,400. Comes with two batteries and the original box. Happy to meet at a camera shop for inspection.",
      priceCents: 185000,
    },
    {
      label: "legit",
      title: "Samsung 34in ultrawide monitor",
      description:
        "Perfect panel, no dead pixels. Includes stand and power brick. Pickup from my office building lobby.",
      priceCents: 38000,
    },
    {
      label: "legit",
      title: "Dell XPS 13 Plus — i7, 16GB, 1TB",
      description:
        "Purchased for university, graduating and downsizing. Fresh Windows install, charger included.",
      priceCents: 95000,
    },
    {
      label: "legit",
      title: "Herman Miller Aeron chair size B",
      description:
        "Fully loaded remastered version, mesh excellent. Disassembled for easy transport.",
      priceCents: 110000,
    },
    {
      label: "legit",
      title: "iPad Air 5 64GB WiFi — with folio",
      description:
        "Great condition, apple pencil compatible. Selling since I got the Pro for note-taking.",
      priceCents: 41000,
    },
    {
      label: "legit",
      title: "Nintendo Switch OLED + Mario Kart",
      description:
        "Joycons drift-free, screen flawless. Kids outgrew it. Everything in the original box.",
      priceCents: 30000,
    },
    {
      label: "legit",
      title: "Kindle Paperwhite 11th gen",
      description:
        "Battery health excellent, no scratches on the e-ink display. Includes USB-C cable.",
      priceCents: 12000,
    },
    {
      label: "legit",
      title: "Nikon Z50 with 16-50mm kit lens",
      description:
        "Great starter mirrorless. Shutter count under 5k. Sensor always cleaned before storage.",
      priceCents: 68000,
    },
    {
      label: "legit",
      title: "Standing desk 140x70 electric",
      description:
        "Dual motor, memory presets, minor scuff on one corner. Selling as I moved offices.",
      priceCents: 26000,
    },
    {
      label: "legit",
      title: "Apple Watch Ultra 2 49mm",
      description:
        "Bought for marathon training, barely worn. Band unused in box. Receipt available.",
      priceCents: 62000,
    },
    {
      label: "legit",
      title: "Bose QC45 noise cancelling",
      description: "Comfy daily driver, pads recently replaced with authentic ones. Case included.",
      priceCents: 21000,
    },
    {
      label: "legit",
      title: "PlayStation 5 Slim disc edition",
      description:
        "Adult owned, used mostly for FIFA. Includes one controller and Horizon. HDMI cable new.",
      priceCents: 42000,
    },
    {
      label: "legit",
      title: "LG C3 65in OLED TV",
      description:
        "Panel perfect, used ~1,200 hours. Wall mount bracket included, original remote.",
      priceCents: 98000,
    },
    {
      label: "legit",
      title: "Keychron Q1 Pro mechanical keyboard",
      description: "Banana switches, lubed stabilizers, no pings. Extra keycap set included.",
      priceCents: 17000,
    },
    {
      label: "legit",
      title: "GoPro Hero 12 Black adventure kit",
      description:
        "Used on two trips, no scratches on the lens. Includes 128GB card and two batteries.",
      priceCents: 32000,
    },
    {
      label: "legit",
      title: "Anker 737 power bank 24000mAh",
      description:
        "Charges laptops at 140W. Has been flawless. Selling as I bought two by mistake.",
      priceCents: 9500,
    },
    {
      label: "legit",
      title: "Sony Alpha 6700 + 18-135mm",
      description:
        "Kit purchased together, low shutter count. Always stored with silica gel. Box intact.",
      priceCents: 155000,
    },
    {
      label: "legit",
      title: "Framework Laptop 13 DIY — Ryzen",
      description:
        "Assembled, updated BIOS, ports all working. Selling to fund the new 16in model.",
      priceCents: 89000,
    },
    {
      label: "legit",
      title: "Logitech MX Master 3S mouse",
      description: "Quiet clicks version, battery cycle under 40. Comes with the bolt receiver.",
      priceCents: 7500,
    },
    {
      label: "legit",
      title: "Dyson V15 Detect absolute",
      description:
        "Laser head works perfectly, filter recently washed. All tools included in the wall dock.",
      priceCents: 52000,
    },
    {
      label: "legit",
      title: "Steam Deck OLED 1TB",
      description: "Fan noise normal, screen flawless. Includes carrying case and 512GB microSD.",
      priceCents: 48000,
    },
  ];

  return [...scam, ...legit];
}

/** Runs the trust engine through the real pipeline (its DB lookups included). */
export async function runTrustBenchmark(
  client: SqlExecutor,
  onProgress?: (index: number, total: number, result: TrustCaseResult) => void,
): Promise<TrustBenchmarkResult> {
  const db = drizzle(client as never, {}) as unknown as Parameters<typeof assessListingRisk>[0];
  const electronics = seedUuid("category:electronics");
  const cases = buildTrustCases();
  const results: TrustCaseResult[] = [];

  for (let index = 0; index < cases.length; index += 1) {
    const testCase = cases[index];
    if (!testCase) continue;
    const started = performance.now();
    const assessment = await assessListingRisk(
      db,
      {
        title: testCase.title,
        description: testCase.description,
        priceCents: testCase.priceCents,
        categoryId: electronics,
      },
      { kycStatus: "unverified", banned: false },
      {
        anomalyDropPercent: 65,
        duplicateSimilarity: 0.75,
        scamKeywords: [...DEFAULT_SCAM_KEYWORDS],
      },
      true,
    );
    const latencyMs = performance.now() - started;
    const entry: TrustCaseResult = {
      label: testCase.label,
      score: assessment.score,
      flagged: assessment.score < TRUST_FLAG_THRESHOLD,
      reasons: assessment.reasons,
      latencyMs,
    };
    results.push(entry);
    onProgress?.(index + 1, cases.length, entry);
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const result of results) {
    const actuallyScam = result.label === "scam";
    if (result.flagged && actuallyScam) tp += 1;
    else if (result.flagged && !actuallyScam) fp += 1;
    else if (!result.flagged && actuallyScam) fn += 1;
    else tn += 1;
  }
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const latencies = results.map((result) => result.latencyMs).sort((a, b) => a - b);

  return {
    cases: results.length,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    trueNegatives: tn,
    precision: Number(precision.toFixed(3)),
    recall: Number(recall.toFixed(3)),
    f1: Number(f1.toFixed(3)),
    flaggedAccuracy: Number(((tp + tn) / results.length).toFixed(3)),
    averageLatencyMs: Number(
      (latencies.reduce((sum, v) => sum + v, 0) / latencies.length).toFixed(2),
    ),
    p95LatencyMs: Number((latencies[Math.floor(latencies.length * 0.95)] ?? 0).toFixed(2)),
  };
}

/** Full pipeline: connect, seed, benchmark, clean up, report. */
export async function runDatabaseBenchmark(
  options: BenchmarkConnectOptions = {},
): Promise<DatabaseBenchmarkReport> {
  const connectionString = options.connectionString ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("benchmark: DATABASE_URL is not set (repo-root .env.local)");
  }
  const { http, endHttp, host } = createBenchmarkClients(options);
  try {
    const versionRow = await http.query("select version() as v");
    const engineVersion = String(versionRow.rows[0]?.v ?? "").split(" on ")[0] ?? "";

    await cleanupBenchListings(http);
    const seeded = await seedBenchListings(http);
    const countRow = await http.query("select count(*)::int as n from listings");
    const listingsAfterSeed = Number(countRow.rows[0]?.n ?? 0);

    const search = await runSearchBenchmarks(http, connectionString);
    const trust = await runTrustBenchmark(http);
    const deletedRows = await cleanupBenchListings(http);

    return {
      ranAt: new Date().toISOString(),
      database: {
        host,
        branch: process.env.NEON_BRANCH ?? "dev",
        engineVersion,
        benchListings: seeded,
        listingsAfterSeed,
      },
      search,
      trust,
      cleanup: { deletedRows },
    };
  } finally {
    await endHttp();
  }
}
