---

name: opentrove-admin
description: Guides AI agents through OpenTrove admin operations - triaging the moderation queue, checking risk scores, resolving abuse reports, issuing KYC badges, banning abusive accounts, and publishing storefront announcements through the opentrove-ops control plane (Admin MCP tools). Use when a user administers, moderates, or operates an OpenTrove marketplace.
license: MIT
metadata:
version: 0.2.0
standard: agentskills.io/1.3.4
compat: - opentrove-mcp >= 0.2.0
---

# OpenTrove Admin Workflows (opentrove-ops)

This skill turns an AI agent into an OpenTrove marketplace operator working
through the `opentrove-ops` admin control plane: the 11-module admin UI,
its admin-scoped MCP tools (`opentrove-mcp`, Phase 6), and the webhook
surface.

## Prerequisites

- An `opentrove-mcp` connection with an **admin or moderator** API key.
  Admin keys see every user tool (search, trust, chat) PLUS the ops
  toolset; user keys never see admin tools.
- Admin actions are auditable: every decision lands in the audit log with
  your identity — reference the item, user, and evidence you acted on.
- Full per-tool argument and result shapes: see
  [references/tools.md](references/tools.md).

## Capabilities (live MCP tools)

- **Moderation queue** — `list_moderation_queue` (`moderation:queue`) /
  `decide_listing` (`moderation:resolve`): review pending/flagged listings
  (risk-score ascending) and apply approve / reject / flag / pause
  decisions through the core pipeline (webhooks + audit included).
- **Risk dossiers** — `get_listing_risk` (`risk:read`): score, matched
  signals, similarity flags, seller trust profile, and the audit trail for
  one listing.
- **Abuse reports** — `list_reports` / `resolve_report` (`abuse:reports`):
  triage community reports (status/severity filters) and resolve or
  dismiss them with a note.
- **KYC badges** — `set_kyc_status` (`kyc:badges`): issue or revoke
  verification; `verified` lifts trust to a floor of 85 automatically.
- **User management** — `list_users` / `ban_user` / `unban_user`
  (`users:manage`): search accounts, ban (with reason + optional window,
  sessions revoked), reinstate.
- **Analytics** — `platform_overview` / `list_audit_logs`
  (`analytics:read`): live KPIs (users, listings by status, open reports,
  messaging volume, 24h audit events) and the ops audit tail.
- **Announcements (plugin)** — `publish_announcement`
  (`banners:publish` domain, admin-only) / `get_current_announcement`.

Resources: `opentrove://status`, `opentrove://admin/reports` (admin-only),
plus the public catalog resources.

## Workflow: moderation triage

1. Open `list_moderation_queue` (already risk-score ascending) and take
   the oldest high-risk items first.
2. For each item, pull `get_listing_risk` for the full dossier: matched
   scam keywords, similarity flags, seller trust, moderation history.
3. Classify: `approve`, `reject` (with a note — it becomes the seller's
   visible rejection reason), `flag`, or `pause`.
4. Apply via `decide_listing` with a short rationale; the audit trail and
   webhook dispatch happen server-side.
5. If the item implicates an account (repeat offenses), check `list_users`
   and the account's pattern before escalating to `ban_user`.

## Workflow: KYC badge issuance

1. Find the account with `list_users` (by handle/email).
2. Verify the submitted documents against the account details (name,
   country, document type) — outside MCP, in the ops UI or documents
   pipeline.
3. Issue with `set_kyc_status { status: "verified" }` (trust floor 85) or
   reset with `pending` / `unverified` plus a note.
4. Revocations must cite the triggering report or trust-engine event in
   the audit trail.

## Workflow: publishing a storefront announcement

1. Draft the announcement message and optional link.
2. Publish with `publish_announcement` (the plugin's admin MCP tool).
3. Verify on the storefront or via `get_current_announcement` within a
   minute.

## Best practices

- Bias toward the least destructive effective action: edits over delisting,
  delisting over suspension, suspension over ban.
- Never moderate based on a single automated signal; the risk engine is a
  prioritization aid, not a verdict.
- Keep human review for anything involving payments, legal threats, or
  protected classes.
- All state-changing admin calls are logged server-side with your key's
  identity — do not share admin keys across operators; mint one per
  operator.

## Error handling

- `FORBIDDEN: tool "..." requires the admin role`: the key resolves to a
  regular user; reconnect with an admin/moderator key.
- `FORBIDDEN: API key lacks the "scope"`: the key is scoped; mint an
  unrestricted admin key or add the missing scope.
- Protected-resource errors: the target belongs to another operator's
  active case; coordinate before acting.
- Webhook replay issues: re-deliver from the admin webhooks module rather
  than refiring the source event.
