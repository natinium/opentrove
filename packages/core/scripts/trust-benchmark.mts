/**
 * Phase 8 trust-engine adversarial benchmark (standalone CLI).
 *
 * Scores 50 labeled listings (25 adversarial scams, 25 legitimate ads)
 * through the REAL production pipeline — `assessListingRisk`, including its
 * two live DB lookups (category median price + pg_trgm duplicate scan) —
 * against the Neon dev branch over the Neon HTTP driver (port 443).
 *
 * Reports precision, recall, F1, flagged accuracy (threshold: riskScore
 * < 50) and per-evaluation latency. Ground truth labels are the case
 * definitions below; every number is measured, none estimated.
 *
 * Usage (from packages/core): pnpm bench:trust
 */
import { existsSync } from "node:fs";
import { seedUuid } from "@opentrove/db";
import { config } from "dotenv";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { assessListingRisk, DEFAULT_SCAM_KEYWORDS } from "../src/index";

for (const file of ["../../.env.local", "../../.env", ".env"]) {
  if (existsSync(file)) config({ path: file, override: true });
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
  db: Parameters<typeof assessListingRisk>[0],
  onProgress?: (index: number, total: number, result: TrustCaseResult) => void,
): Promise<TrustBenchmarkResult> {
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

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("trust benchmark: DATABASE_URL is not set");
  const db = drizzleNeonHttp({ connection: url, casing: "snake_case" }) as unknown as Parameters<
    typeof assessListingRisk
  >[0];

  console.log("=== OpenTrove trust-engine benchmark ===");
  const report = await runTrustBenchmark(db, (index, total, result) => {
    if (index % 10 === 0) {
      console.log(
        `  case ${index}/${total}: ${result.label} score=${result.score} flagged=${result.flagged}`,
      );
    }
  });
  console.log(
    `  tp=${report.truePositives} fp=${report.falsePositives} fn=${report.falseNegatives} tn=${report.trueNegatives}`,
  );
  console.log(
    `  precision=${report.precision} recall=${report.recall} f1=${report.f1} flaggedAccuracy=${report.flaggedAccuracy}`,
  );
  console.log(`  latency avg=${report.averageLatencyMs}ms p95=${report.p95LatencyMs}ms`);
}

await main();
