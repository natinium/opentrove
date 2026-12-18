#!/usr/bin/env node
/**
 * OpenTrove MCP stdio CLI — `pnpm --filter @opentrove/mcp mcp:stdio`.
 *
 * Connects DIRECTLY to the OpenTrove database (no web app required),
 * authenticates the session with a Better Auth `ot_` API key, and serves
 * the dual-role MCP server over newline-delimited JSON-RPC on stdio —
 * the transport Claude Desktop, Claude Code, and Cursor configure as
 * `"command": "..."` MCP servers.
 *
 * Configuration:
 *   OPENTROVE_API_KEY (or `--api-key <key>`)  the `ot_…` key to act as
 *   DATABASE_URL                              pooled Neon connection string
 *
 * Only JSON-RPC traffic goes to stdout; diagnostics go to stderr.
 * Exits non-zero when the key is missing or rejected.
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

// Repo-root env first (Neon-managed), then package-local files.
import { config } from "dotenv";

for (const file of ["../../.env.local", "../../.env", ".env.local", ".env"]) {
  if (existsSync(file)) {
    config({ path: file, override: true });
  }
}

interface CliArgs {
  apiKey?: string;
  help: boolean;
}

function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = { help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--api-key" || arg === "-k") {
      args.apiKey = argv[index + 1];
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    }
  }
  return args;
}

const HELP = `
opentrove-mcp — dual-role OpenTrove MCP server (stdio)

Usage: pnpm --filter @opentrove/mcp mcp:stdio [--api-key ot_...] [--help]

Environment:
  OPENTROVE_API_KEY   ot_ API key minted in the OpenTrove settings UI
  DATABASE_URL        pooled Postgres connection string (Neon)
`;

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(`${HELP}\n`);
    return;
  }

  const apiKey = args.apiKey ?? process.env.OPENTROVE_API_KEY ?? "";
  if (!apiKey) {
    process.stderr.write(
      "[opentrove-mcp] No API key provided. Set OPENTROVE_API_KEY or pass --api-key <ot_...>.\n",
    );
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    process.stderr.write("[opentrove-mcp] DATABASE_URL is not configured.\n");
    process.exit(1);
  }

  const { getDb } = await import("@opentrove/db");
  const {
    defaultOpenTrovePlugins,
    defineOpenTroveConfig,
    InMemoryStorageProvider,
    OPENTROVE_BRAND,
    OPENTROVE_CURRENCIES,
  } = await import("@opentrove/core");
  const { createMcpServer } = await import("./server");
  const { resolveMcpActorFromApiKey } = await import("./auth");

  const db = getDb();
  const actor = await resolveMcpActorFromApiKey(db, apiKey);
  if (!actor) {
    process.stderr.write("[opentrove-mcp] API key rejected (unknown, disabled, or expired).\n");
    process.exit(1);
  }
  if (actor.banned) {
    const expired = actor.banExpires !== null && actor.banExpires.getTime() <= Date.now();
    if (!expired) {
      process.stderr.write(
        `[opentrove-mcp] Account ${actor.handle} is banned${actor.banReason ? `: ${actor.banReason}` : ""}.\n`,
      );
      process.exit(1);
    }
  }

  const instance = defineOpenTroveConfig({
    db,
    brand: {
      name: OPENTROVE_BRAND.name,
      tagline: OPENTROVE_BRAND.tagline,
      defaultCurrency: "USD",
      supportedCurrencies: OPENTROVE_CURRENCIES,
    },
    storage: { provider: new InMemoryStorageProvider() },
    plugins: defaultOpenTrovePlugins(),
  });
  const server = createMcpServer({ instance });

  process.stderr.write(
    `[opentrove-mcp] ready — role=${actor.role} key="${actor.apiKeyName ?? "unnamed"}" tools=${server.tools.length}\n`,
  );

  const rl = createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    void (async () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed) as unknown;
      } catch {
        process.stdout.write(
          `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`,
        );
        return;
      }
      const response = await server.handle(parsed, {
        actor,
        db,
        instance,
      });
      if (response !== null) {
        process.stdout.write(`${JSON.stringify(response)}\n`);
      }
    })();
  });
  rl.on("close", () => {
    process.stderr.write("[opentrove-mcp] stdin closed — shutting down.\n");
    process.exit(0);
  });
}

main().catch((error: unknown) => {
  process.stderr.write(
    `[opentrove-mcp] fatal: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
