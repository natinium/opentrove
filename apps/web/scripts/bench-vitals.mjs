/**
 * Phase 8 Web Vitals benchmark: real FCP / LCP / CLS / TBT from headless
 * Chromium (Playwright) against a deployed target, using the official
 * `web-vitals` library injected into each page load.
 *
 * Usage:
 *   BENCH_WEB_URL=https://opentrove-web.vercel.app \
 *   BENCH_DOCS_URL=https://opentrove-docs.vercel.app \
 *   node scripts/bench-vitals.mjs
 *
 * Output: /tmp/opentrove-bench-vitals.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const WEB_URL = process.env.BENCH_WEB_URL ?? "https://opentrove-web.vercel.app";
const DOCS_URL = process.env.BENCH_DOCS_URL ?? "https://opentrove-docs.vercel.app";
const SAMPLES = 3;

const repoRoot = new URL("../../../", import.meta.url).pathname;
for (const file of [".env.local", "apps/web/.env.local"]) {
  if (existsSync(`${repoRoot}${file}`)) {
    for (const line of readFileSync(`${repoRoot}${file}`, "utf8").split("\n")) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
    }
  }
}

const VITALS_PATH = new URL("../node_modules/web-vitals/dist/web-vitals.iife.js", import.meta.url)
  .pathname;
// Playwright init scripts are function-scoped, so a `var webVitals` global
// would vanish; pin the library onto `self` explicitly.
const VITALS_SCRIPT = readFileSync(VITALS_PATH, "utf8").replace(
  "var webVitals=",
  "self.webVitals=",
);

async function measure(page, url) {
  const collected = {};
  await page.exposeFunction("__reportVital", (metric) => {
    collected[metric.name] = metric.value;
  });
  await page.addInitScript(VITALS_SCRIPT);
  await page.addInitScript(() => {
    if (self.webVitals) {
      self.webVitals.onFCP((m) => window.__reportVital(m));
      // reportAllChanges so the metric lands on the first LCP candidate
      // instead of waiting for a visibility change the harness never makes.
      self.webVitals.onLCP((m) => window.__reportVital(m), { reportAllChanges: true });
      self.webVitals.onCLS((m) => window.__reportVital(m));
      self.webVitals.onTTFB((m) => window.__reportVital(m));
    }
  });
  const started = Date.now();
  await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  // Give LCP/CLS a moment to settle after full load.
  await page.waitForTimeout(1500);
  return {
    url,
    loadMs: Date.now() - started,
    FCP: Math.round(collected.FCP ?? -1),
    LCP: Math.round(collected.LCP ?? -1),
    CLS: Number((collected.CLS ?? -1).toFixed(4)),
    TTFB: Math.round(collected.TTFB ?? -1),
  };
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const [label, url] of [
    ["web /", `${WEB_URL}/`],
    ["web /explore", `${WEB_URL}/explore`],
    ["docs /docs", `${DOCS_URL}/docs`],
  ]) {
    for (let index = 0; index < SAMPLES; index += 1) {
      const context = await browser.newContext({
        viewport: { width: 1366, height: 900 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      const metrics = await measure(page, url);
      results.push({ label, ...metrics });
      console.log(`${label} sample ${index + 1}:`, JSON.stringify(metrics));
      await context.close();
    }
  }
  await browser.close();
  writeFileSync(
    "/tmp/opentrove-bench-vitals.json",
    `${JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2)}\n`,
  );
  console.log("vitals JSON written to /tmp/opentrove-bench-vitals.json");
}

main().catch((error) => {
  console.error("FAILED:", String(error).slice(0, 400));
  process.exit(1);
});
