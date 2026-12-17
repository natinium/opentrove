/**
 * The OpenTrove instance powering `/api/v1/*`: Drizzle-backed domain
 * services with the four flagship plugins, plus Vercel Blob storage when
 * configured. Lazy via `getOpenTrove()` so `next build` never needs
 * `DATABASE_URL` or a Blob token.
 */
import {
  defaultOpenTrovePlugins,
  defineOpenTroveConfig,
  InMemoryStorageProvider,
  OPENTROVE_BRAND,
  OPENTROVE_CURRENCIES,
  type OpenTroveInstance,
  type StorageProvider,
} from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { VercelBlobStorage } from "./storage";

function createInstance(): OpenTroveInstance {
  let storage: StorageProvider;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    storage = new VercelBlobStorage();
  } else {
    // Safe local-dev fallback; uploads live only for the process lifetime.
    storage = new InMemoryStorageProvider();
  }
  return defineOpenTroveConfig({
    db: getDb(),
    brand: {
      name: OPENTROVE_BRAND.name,
      tagline: OPENTROVE_BRAND.tagline,
      defaultCurrency: "USD",
      supportedCurrencies: OPENTROVE_CURRENCIES,
    },
    storage: { provider: storage },
    plugins: defaultOpenTrovePlugins(),
  });
}

type OpenTroveGlobal = typeof globalThis & { __opentroveInstance?: OpenTroveInstance };
const globalForOpenTrove = globalThis as OpenTroveGlobal;

/** Cached OpenTrove instance (per warm lambda / dev process). */
export function getOpenTrove(): OpenTroveInstance {
  if (!globalForOpenTrove.__opentroveInstance) {
    globalForOpenTrove.__opentroveInstance = createInstance();
  }
  return globalForOpenTrove.__opentroveInstance;
}
