/**
 * Better Auth instance for OpenTrove (Phase 3).
 *
 * - Drizzle adapter over the pooled Neon Postgres client from `@opentrove/db`.
 * - UUID ids to match the marketplace schema (`user.id` text uuid).
 * - Email + password sign-in; marketplace profile fields are exposed as
 *   `user.additionalFields` strictly mapped to real Phase 2 column names.
 * - Governance columns (`role`, `banned`, KYC, trust, rating) are
 *   `input: false` — clients can never self-promote or fake trust.
 * - Plugin order matters: `nextCookies()` must come last so route-handler
 *   responses share cookies with the Next.js runtime.
 *
 * The instance is lazy (`getAuth()`): nothing touches the database (or
 * requires `DATABASE_URL`) at module scope, so `next build` stays safe in
 * CI environments without credentials.
 */
import { apiKey } from "@better-auth/api-key";
import { account, apikey, getDb, session, user, verification } from "@opentrove/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { openAPI } from "better-auth/plugins/open-api";
import { phoneNumber } from "better-auth/plugins/phone-number";
import { recordOtp } from "./otp-outbox";

/**
 * Marketplace profile fields exposed on the Better Auth `user` model.
 * Every entry maps 1:1 to a real `packages/db` column — no phantom fields.
 * `role`, ban flags, KYC status and trust metrics are server-managed.
 */
const MARKETPLACE_USER_FIELDS = {
  handle: { type: "string", required: false, input: true } as const,
  phone: { type: "string", required: false, input: true } as const,
  locationCity: { type: "string", required: false, input: true } as const,
  bio: { type: "string", required: false, input: true } as const,
  avatarBg: {
    type: "string",
    required: false,
    input: true,
    defaultValue: "bg-[#010094]",
  } as const,
  // Governance fields — readable, never client-writable.
  kycStatus: {
    type: "string",
    required: true,
    input: false,
    defaultValue: "unverified",
  } as const,
  trustScore: { type: "number", required: true, input: false, defaultValue: 80 } as const,
  rating: { type: "string", required: true, input: false, defaultValue: "5.00" } as const,
  reviewsCount: { type: "number", required: true, input: false, defaultValue: 0 } as const,
  role: { type: "string", required: true, input: false, defaultValue: "user" } as const,
  banned: { type: "boolean", required: true, input: false, defaultValue: false } as const,
  banReason: { type: "string", required: false, input: false } as const,
  banExpires: { type: "date", required: false, input: false } as const,
};

function buildAuth() {
  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: { user, session, account, verification, apikey },
    }),
    advanced: {
      // Phase 2 `user.id` / api key ids are text UUIDs; joined queries are
      // materially faster against the Neon pooler.
      database: { generateId: "uuid", joins: true },
    },
    emailAndPassword: {
      enabled: true,
      revokeSessionsOnPasswordReset: true,
    },
    user: {
      additionalFields: MARKETPLACE_USER_FIELDS,
    },
    plugins: [
      admin({
        // Platform roles are `user | moderator | admin`; the Better Auth
        // admin APIs (ban, impersonation, user listing) are restricted to
        // `admin` — moderators act through `/api/v1/admin/*`, which gates
        // both staff roles in `requireAdmin()`.
        adminRoles: ["admin"],
        defaultRole: "user",
      }),
      phoneNumber({
        // Dev/test in-memory OTP outbox (SMS provider lands in Phase 4).
        sendOTP: async ({ phoneNumber: number, code }) => {
          recordOtp(number, code);
          if (process.env.NODE_ENV === "production") {
            console.info(
              `[opentrove] phone OTP issued for ${number.slice(0, 4)}*** (${code.length} digits)`,
            );
          } else {
            // Local dev only: print the code so the flow completes end-to-end.
            console.info(`[opentrove] phone OTP for ${number.slice(0, 4)}***: ${code}`);
          }
        },
      }),
      bearer(),
      // `ot_`-prefixed keys so `Authorization: Bearer ot_...` and the
      // `x-api-key` header both identify machine credentials.
      // Better Auth's stock per-key verification budget is 10 requests
      // per DAY, which silently throttles scripted SDK/MCP usage after
      // the 10th call. Keys are the machine surface for /api/v1 and
      // /api/mcp: the per-route Postgres limiters own abuse control, so
      // this budget only needs to absorb verification bursts.
      apiKey({
        defaultPrefix: "ot_",
        rateLimit: { enabled: true, timeWindow: 60_000, maxRequests: 120 },
      }),
      openAPI(),
      // Shares cookies with the Next.js handler — keep it last.
      nextCookies(),
    ],
  });
}

/** The fully plugin-augmented instance type (server APIs, client inference). */
type AuthInstance = ReturnType<typeof buildAuth>;

/** Exported for `inferAdditionalFields` in the browser client (type-only). */
export type { AuthInstance };

export function createAuth(): AuthInstance {
  return buildAuth();
}

type AuthGlobal = typeof globalThis & { __opentroveAuth?: AuthInstance };
const globalForAuth = globalThis as AuthGlobal;

/** Cached Better Auth instance (per warm lambda / dev process). */
export function getAuth(): AuthInstance {
  if (!globalForAuth.__opentroveAuth) {
    globalForAuth.__opentroveAuth = createAuth();
  }
  return globalForAuth.__opentroveAuth;
}
