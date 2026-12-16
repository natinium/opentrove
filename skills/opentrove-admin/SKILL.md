---

name: opentrove-admin
description: Guides AI agents through OpenTrove admin operations - triaging the moderation queue, checking risk scores, resolving abuse reports, issuing KYC badges, and publishing storefront banners through the opentrove-ops control plane (Admin MCP tools). Use when a user administers, moderates, or operates an OpenTrove marketplace.
license: MIT
metadata:
version: 0.1.0
standard: agentskills.io/1.3.4
compat: - opentrove-mcp >= 0.2.0
---

# OpenTrove Admin Workflows (opentrove-ops)

This skill turns an AI agent into an OpenTrove marketplace operator working
through the `opentrove-ops` admin control plane: the 11-module admin UI,
its admin-scoped MCP tools, and the webhook surface.

## Prerequisites

- An `opentrove-mcp` connection with the `admin` role (admin scopes are
  disjoint from user scopes).
- Admin actions are auditable: every decision should reference the item,
  user, and evidence you acted on.

## Capabilities

- **Moderation queue** - `[MCP: moderation:queue]` / `moderation:resolve` -
  review flagged listings and ads awaiting approval.
- **Risk assessment** - `[MCP: risk:read]` - read the risk engine's score
  breakdown for a user or listing (trust history, velocity, signals).
- **Abuse reports** - `[MCP: abuse:reports]` - triage, investigate, and
  resolve incoming reports.
- **KYC badges** - `[MCP: kyc:badges]` - verify identity documents and issue
  or revoke verification badges that feed the trust engine.
- **Storefront banners** - `[MCP: banners:publish]` - publish or schedule
  marketplace-wide banners and announcements.
- **User management** - `[MCP: users:manage]` - suspend, reinstate, or
  inspect accounts.
- **Analytics** - `[MCP: analytics:read]` - pull Chart.js-ready aggregates
  from the Bento analytics dashboard.

## Workflow: moderation triage

1. Open `moderation:queue` and sort by risk score (descending) and age.
2. For each item, read the full context: `risk:read` breakdown, the
   listing's content, and the reporter's history when present.
3. Classify the item: approve, request edits, delist, or escalate to a
   human admin for legal or safety issues.
4. Record the decision via `moderation:resolve` with a short rationale.
   Decisions without rationale are rejected by the API.
5. If the item implicates an account (repeat offenses), check
   `abuse:reports` for a pattern before acting on the user.

## Workflow: KYC badge issuance

1. Request the pending verifications via `kyc:badges`.
2. Verify the submitted documents against the account's details (name,
   country, document type).
3. Issue the badge with `kyc:badges` (approve) or reject with a reason.
4. Revocations must cite the triggering report or trust-engine event.

## Workflow: publishing a storefront banner

1. Draft the banner copy and call-to-action link.
2. Confirm scheduling window (timezone-aware) and audience.
3. Publish with `banners:publish`; verify on the storefront within a minute.

## Best practices

- Bias toward the least destructive effective action: edits over delisting,
  delisting over suspension, suspension over ban.
- Never moderate based on a single automated signal; the risk engine is a
  prioritization aid, not a verdict.
- Keep human review for anything involving payments, legal threats, or
  protected classes.
- All state-changing admin calls are logged server-side with your session
  identity - do not share admin sessions across operators.

## Error handling

- Missing scope errors: the session role is `user`, not `admin`.
- Protected-resource errors: the target belongs to another operator's active
  case; coordinate before acting.
- Webhook replay issues: re-deliver from the admin webhooks module rather
  than refiring the source event.
