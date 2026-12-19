/**
 * CLI entry for the Phase 8 database + trust engine benchmark.
 *
 * Usage: pnpm --filter @opentrove/db bench
 * Output: human-readable summary + machine JSON written to
 * `/tmp/opentrove-bench-db.json` (BENCHMARKS.md is generated from that file).
 */
import { writeFileSync } from "node:fs";
import { runDatabaseBenchmark } from "./benchmark";

process.on("uncaughtException", (error) => {
  console.error(
    "UNCAUGHT_EXCEPTION:",
    JSON.stringify(error, Object.getOwnPropertyNames(error)).slice(0, 400),
  );
  process.exit(3);
});
process.on("unhandledRejection", (error) => {
  console.error(
    "UNHANDLED_REJECTION:",
    JSON.stringify(error, Object.getOwnPropertyNames(error)).slice(0, 400),
  );
  process.exit(4);
});

/**
 * The pooled WSS session occasionally drops mid-run (Neon pooler idle
 * kills); a fresh full run re-seeds deterministically, so retry once.
 */
async function runWithRetry(): Promise<ReturnType<typeof runDatabaseBenchmark>> {
  try {
    return await runDatabaseBenchmark();
  } catch (error) {
    console.error(`first run failed (${String(error).slice(0, 120)}) — retrying once`);
    return await runDatabaseBenchmark();
  }
}

const report = await runWithRetry();

console.log("=== OpenTrove database benchmark ===");
console.log(`ran at:        ${report.ranAt}`);
console.log(`host:          ${report.database.host}`);
console.log(`engine:        ${report.database.engineVersion}`);
console.log(
  `bench rows:    ${report.database.benchListings} seeded, total listings ${report.database.listingsAfterSeed}`,
);
console.log("");
for (const scenario of report.search) {
  console.log(`[${scenario.scenario}] matched=${scenario.matchedRows}`);
  console.log(
    `  client  p50=${scenario.client.p50}ms  p95=${scenario.client.p95}ms  mean=${scenario.client.mean}ms`,
  );
  console.log(
    `  server  p50=${scenario.server.p50}ms  p95=${scenario.server.p95}ms  mean=${scenario.server.mean}ms`,
  );
  console.log(`  explain analyze execution: ${scenario.explainExecutionMs}ms`);
}
console.log("");
console.log(`[trust-engine] cases=${report.trust.cases}`);
console.log(
  `  tp=${report.trust.truePositives} fp=${report.trust.falsePositives} fn=${report.trust.falseNegatives} tn=${report.trust.trueNegatives}`,
);
console.log(
  `  precision=${report.trust.precision} recall=${report.trust.recall} f1=${report.trust.f1} flaggedAccuracy=${report.trust.flaggedAccuracy}`,
);
console.log(`  latency avg=${report.trust.averageLatencyMs}ms p95=${report.trust.p95LatencyMs}ms`);
console.log("");
console.log(`[cleanup] deleted ${report.cleanup.deletedRows} BENCH- rows`);

writeFileSync("/tmp/opentrove-bench-db.json", `${JSON.stringify(report, null, 2)}\n`);
console.log("JSON report written to /tmp/opentrove-bench-db.json");
