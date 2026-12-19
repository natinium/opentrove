/**
 * Shared audit-log writer for the admin control plane
 * (`/api/v1/admin/*`). Every admin mutation appends one row to the
 * `audit_logs` table through this helper so the publicId convention,
 * varchar guards, and default metadata stay in one place.
 */
import { type AuditStream, auditLogs, type OpenTroveDatabase } from "@opentrove/db";

export interface AuditEventInput {
  /** Which ops stream tails this event. */
  stream: AuditStream;
  /** Acting user id (`null` for system-triggered events). */
  actorId: string | null;
  /** Human label for the actor (their `@handle`). */
  actorLabel: string;
  /** Dot-namespaced action, e.g. `listing.approved`. */
  action: string;
  /** One-line human summary shown in the audit tail. */
  summary: string;
  /** Target resource kind: `listing`, `user`, `webhook`, ... */
  targetType: string;
  /** Human-facing target reference (publicId, handle, slug, ...). */
  targetId: string;
  /** Extra structured context (defaults to `{}`). */
  metadata?: Record<string, unknown>;
}

/** Next human-facing audit reference (`AUD-` + 5 random digits). */
export function nextAuditPublicId(): string {
  return `AUD-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

/**
 * Appends one audit row. Pass the transaction client so batch operations
 * keep their audit trail inside the same ACID transaction as the writes.
 */
export async function writeAudit(db: OpenTroveDatabase, event: AuditEventInput): Promise<void> {
  await db.insert(auditLogs).values({
    publicId: nextAuditPublicId(),
    stream: event.stream,
    actorId: event.actorId,
    actorLabel: event.actorLabel.slice(0, 80),
    action: event.action.slice(0, 80),
    summary: event.summary,
    targetType: event.targetType.slice(0, 40),
    targetId: event.targetId.slice(0, 80),
    metadata: event.metadata ?? {},
  });
}
