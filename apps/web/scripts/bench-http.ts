/**
 * Phase 8 HTTP / serverless benchmark (tsx script).
 *
 * Measures real end-to-end response latencies against a DEPLOYED OpenTrove
 * target (preview or production), plus live artifact counts (OpenAPI paths,
 * MCP tools/resources). Every number is measured — nothing is estimated.
 *
 * Usage:
 *   BENCH_WEB_URL=https://opentrove-web.vercel.app \
 *   BENCH_DOCS_URL=https://opentrove-docs.vercel.app \
 *   pnpm --filter web bench:http
 *
 * Output: /tmp/opentrove-bench-http.json + human-readable summary.
 * Secrets: the demo credentials are the public portfolio logins; the minted
 * MCP API key is deleted at the end and never printed.
 */
import { writeFileSync } from "node:fs";

const WEB_URL = process.env.BENCH_WEB_URL ?? "https://opentrove-web.vercel.app";
const DOCS_URL = process.env.BENCH_DOCS_URL ?? "https://opentrove-docs.vercel.app";
const ITERATIONS = 25;
const DEMO_EMAIL = "admin@opentrove.dev";
const DEMO_PASSWORD = "Demo1234!";

interface Sample {
  status: number;
  ms: number;
  bytes: number;
}

function stats(samples: Sample[]): { p50: number; p95: number; mean: number } {
  const sorted = [...samples].sort((a, b) => a.ms - b.ms);
  if (sorted.length === 0) return { p50: 0, p95: 0, mean: 0 };
  const pick = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? {
      status: 0,
      ms: 0,
      bytes: 0,
    };
  const mean = sorted.reduce((sum, s) => sum + s.ms, 0) / sorted.length;
  return {
    p50: Number(pick(0.5).ms.toFixed(0)),
    p95: Number(pick(0.95).ms.toFixed(0)),
    mean: Number(mean.toFixed(0)),
  };
}

async function sample(url: string, init?: RequestInit): Promise<Sample> {
  const started = performance.now();
  const response = await fetch(url, { ...init, redirect: "follow" });
  const body = await response.arrayBuffer();
  return {
    status: response.status,
    ms: performance.now() - started,
    bytes: body.byteLength,
  };
}

async function benchEndpoint(label: string, url: string, init?: RequestInit) {
  const samples: Sample[] = [];
  let lastStatus = 0;
  for (let index = 0; index < ITERATIONS; index += 1) {
    const result = await sample(url, init);
    lastStatus = result.status;
    samples.push(result);
  }
  const s = stats(samples);
  return { label, url, status: lastStatus, ...s, bytes: samples[0]?.bytes ?? 0 };
}

/** Signs in as the demo admin and mints a throwaway MCP API key. */
async function mintApiKey(): Promise<{ cookie: string; apiKey: string; keyId: string }> {
  const origin = new URL(WEB_URL).origin;
  const headers = { "Content-Type": "application/json", Origin: origin };
  const signIn = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
  });
  if (!signIn.ok) {
    throw new Error(`demo sign-in failed: HTTP ${signIn.status}`);
  }
  const setCookies = signIn.headers.getSetCookie();
  const cookie = setCookies.map((value) => value.split(";")[0]).join("; ");

  const create = await fetch(`${origin}/api/auth/api-key/create`, {
    method: "POST",
    headers: { ...headers, Cookie: cookie },
    body: JSON.stringify({ name: "phase8-bench", prefix: "ot_bench" }),
  });
  if (!create.ok) {
    throw new Error(`api-key create failed: HTTP ${create.status}`);
  }
  const payload = (await create.json()) as { id?: string; key?: string };
  if (!payload.key || !payload.id) {
    throw new Error("api-key create returned no key");
  }
  return { cookie, apiKey: payload.key, keyId: payload.id };
}

async function revokeApiKey(cookie: string, keyId: string): Promise<boolean> {
  const origin = new URL(WEB_URL).origin;
  const del = await fetch(`${origin}/api/auth/api-key/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie },
    body: JSON.stringify({ keyId }),
  });
  return del.ok;
}

async function main() {
  console.log(`web:  ${WEB_URL}`);
  console.log(`docs: ${DOCS_URL}`);

  const { cookie, apiKey, keyId } = await mintApiKey();
  console.log("minted throwaway MCP API key (never printed)");

  try {
    const mcpInit = {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    };
    const endpoints = [
      { label: "web GET /", url: `${WEB_URL}/`, init: undefined },
      // 9C-8: storefront feed + authenticated ops plane coverage.
      { label: "web GET /explore", url: `${WEB_URL}/explore`, init: undefined },
      {
        label: "web GET /admin (session)",
        url: `${WEB_URL}/admin`,
        init: cookie ? { headers: { Cookie: cookie } } : undefined,
      },
      { label: "web GET /api/v1/health", url: `${WEB_URL}/api/v1/health`, init: undefined },
      {
        label: "web GET /api/v1/listings?q=Makbook",
        url: `${WEB_URL}/api/v1/listings?q=Makbook&limit=20`,
        init: undefined,
      },
      {
        label: "web GET /api/v1/openapi.json",
        url: `${WEB_URL}/api/v1/openapi.json`,
        init: undefined,
      },
      { label: "web GET /brand", url: `${WEB_URL}/brand`, init: undefined },
      { label: "web POST /api/mcp tools/list", url: `${WEB_URL}/api/mcp`, init: mcpInit },
      { label: "docs GET /", url: `${DOCS_URL}/`, init: undefined },
      { label: "docs GET /docs", url: `${DOCS_URL}/docs`, init: undefined },
      {
        label: "docs GET /docs/integrations/mcp-server",
        url: `${DOCS_URL}/docs/integrations/mcp-server`,
        init: undefined,
      },
      { label: "docs GET /llms.txt", url: `${DOCS_URL}/llms.txt`, init: undefined },
      { label: "docs GET /llms-full.txt", url: `${DOCS_URL}/llms-full.txt`, init: undefined },
    ];

    const results = [];
    for (const endpoint of endpoints) {
      const result = await benchEndpoint(endpoint.label, endpoint.url, endpoint.init);
      results.push(result);
      console.log(
        `${result.status}  p50=${String(result.p50).padStart(5)}ms  p95=${String(result.p95).padStart(5)}ms  ${result.bytes}B  ${result.label}`,
      );
    }

    // Live artifact counts.
    const openapi = (await (await fetch(`${WEB_URL}/api/v1/openapi.json`)).json()) as {
      openapi?: string;
      paths?: Record<string, unknown>;
    };
    const mcpTools = (await (await fetch(`${WEB_URL}/api/mcp`, mcpInit)).json()) as {
      result?: { tools?: unknown[] };
    };
    const health = (await (await fetch(`${WEB_URL}/api/v1/health`)).json()) as {
      data?: { pgTrgm?: boolean; dbStatus?: string };
    };

    const report = {
      ranAt: new Date().toISOString(),
      targets: { web: WEB_URL, docs: DOCS_URL },
      iterations: ITERATIONS,
      endpoints: results,
      artifacts: {
        openapiVersion: openapi.openapi ?? null,
        openapiPathCount: Object.keys(openapi.paths ?? {}).length,
        mcpToolCount: mcpTools.result?.tools?.length ?? null,
        healthPgTrgm: health.data?.pgTrgm ?? null,
        healthDbStatus: health.data?.dbStatus ?? null,
      },
    };
    writeFileSync("/tmp/opentrove-bench-http.json", `${JSON.stringify(report, null, 2)}\n`);
    console.log("");
    console.log(
      `artifacts: openapi ${report.artifacts.openapiVersion} paths=${report.artifacts.openapiPathCount} mcpTools=${report.artifacts.mcpToolCount} pgTrgm=${report.artifacts.healthPgTrgm}`,
    );
    console.log("JSON report written to /tmp/opentrove-bench-http.json");
  } finally {
    const revoked = await revokeApiKey(cookie, keyId);
    console.log(
      `throwaway API key ${revoked ? "revoked" : "REVOKE FAILED (manual cleanup needed)"}`,
    );
  }
}

main().catch((error) => {
  console.error("FAILED:", String(error).slice(0, 400));
  process.exit(1);
});
