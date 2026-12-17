/**
 * In-memory OTP outbox for the Better Auth `phoneNumber()` plugin.
 *
 * Production SMS delivery lands in Phase 4; until then `sendOTP` records
 * each code here so automated Vitest runs (and local dev) can complete
 * phone-verification flows end-to-end without a provider. Entries are
 * capped and auto-expired to keep the map small.
 */

interface OtpEntry {
  code: string;
  phoneNumber: string;
  createdAt: number;
  expiresAt: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 100;

type OtpGlobal = typeof globalThis & { __opentroveOtpOutbox?: Map<string, OtpEntry> };
const globalForOtp = globalThis as OtpGlobal;
if (!globalForOtp.__opentroveOtpOutbox) {
  globalForOtp.__opentroveOtpOutbox = new Map<string, OtpEntry>();
}
const outbox: Map<string, OtpEntry> = globalForOtp.__opentroveOtpOutbox;

function prune(now: number): void {
  for (const [key, entry] of outbox) {
    if (entry.expiresAt <= now) outbox.delete(key);
  }
  while (outbox.size > MAX_ENTRIES) {
    const oldest = [...outbox.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
    if (!oldest) break;
    outbox.delete(oldest[0]);
  }
}

/** Records an OTP delivery (called by `phoneNumber({ sendOTP })`). */
export function recordOtp(phoneNumber: string, code: string): void {
  const now = Date.now();
  prune(now);
  outbox.set(phoneNumber, { code, phoneNumber, createdAt: now, expiresAt: now + OTP_TTL_MS });
}

/**
 * Test/dev helper: the most recent code for a number (or `null` when
 * absent/expired). Never used by production request paths.
 */
export function latestOtpFor(phoneNumber: string): string | null {
  const entry = outbox.get(phoneNumber);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.code;
}

/** Test helper: clear the outbox between suites. */
export function clearOtpOutbox(): void {
  outbox.clear();
}
