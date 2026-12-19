---

name: opentrove-user
description: Guides AI agents through OpenTrove buyer and seller workflows - searching marketplace listings, checking seller trust scores, saving items, messaging sellers, and drafting or managing ads via the OpenTrove MCP server and REST API. Use when a user wants to buy, sell, browse, or negotiate on an OpenTrove marketplace.
license: MIT
metadata:
version: 0.2.0
standard: agentskills.io/1.3.4
compat: - opentrove-mcp >= 0.2.0
---

# OpenTrove User Workflows (Buyers and Sellers)

This skill turns an AI agent into a capable OpenTrove marketplace user. It
covers browsing, buying, selling, and negotiating through the OpenTrove MCP
server (`opentrove-mcp`, Phase 6, dual-role) or the REST API v1.

## Prerequisites

- A configured `opentrove-mcp` connection with a user API key:
  - **HTTP (Streamable HTTP / JSON-RPC):** `POST <deployment>/api/mcp` with
    `x-api-key: ot_...` (or `Authorization: Bearer ot_...`).
  - **Stdio (direct database):** `pnpm --filter @opentrove/mcp mcp:stdio -- --api-key ot_...`
    with `DATABASE_URL` set.
- Mint keys in the web app under **Settings → Developer & MCP API Keys**.
- Full per-tool argument and result shapes: see
  [references/tools.md](references/tools.md).

## Capabilities (live MCP tools)

- **Identity** — `whoami`: confirm the key's actor, role, trust, and scopes.
- **Search listings** — `search_listings` (`listings:search`): hybrid
  full-text + trigram search with category, location, price, condition,
  verified-seller, and dynamic attribute filters; cursor pagination.
- **Read listings** — `get_listing` (`listings:read`): full listing with
  photos, dynamic attributes, seller and location summaries. Owners and
  staff also see non-public statuses and rejection reasons.
- **Check seller trust** — `get_seller_trust` (`trust:read`): trust score,
  KYC badge, rating, review count, and live listing statistics.
- **Create ads** — `create_listing` (`listings:create`): runs the full
  platform pipeline (attribute validation, trust-engine scoring,
  moderation routing, webhooks) and returns the moderation verdict.
- **Report abuse** — `report_listing`: file a community report.
- **Watchlist** — `list_saved_items` / `save_listing` / `unsave_listing`
  (`saved-items:manage`): idempotent bookmark management.
- **Chat** — `list_conversations` / `get_conversation` / `send_message`
  (`chat:read` / `chat:send`): negotiate with buyers/sellers; open a
  conversation on a listing or append to an existing thread.
- **Announcements (plugin)** — `get_current_announcement`: the live
  storefront announcement bar, contributed by the announcements plugin.

Resources: `opentrove://status`, `opentrove://categories`,
`announcement://current`, `listing://{ref}` (uuid, `AD-xxxxx` public id,
or slug).

## Workflow: buying

1. Clarify what the user wants (item, budget, currency, location).
2. Search with `search_listings`; present top matches with price, currency,
   and location. Results are always approved listings only.
3. Before recommending a purchase, call `get_seller_trust` and surface the
   KYC status and trust score.
4. Ask concrete questions via `send_message` (open on the listing); no
   personal data like phone numbers or addresses in chat.
5. Save shortlisted items with `save_listing` for price-drop tracking.

## Workflow: selling

1. Collect item details: title, description, category, condition, price
   (minor units, cents), currency (USD / ETB / EUR / GBP).
2. Look up the category schema (`opentrove://categories`) and fill its
   required attributes (e.g. electronics requires `brand`); attributes are
   validated server-side by `@opentrove/core`.
3. Publish with `create_listing`. Respect the returned `status`:
   `pending` means the trust engine flagged it for review; surface
   `riskScore` / `riskReasons` feedback to the seller.
4. Monitor incoming questions via `list_conversations` / `get_conversation`
   and reply with `send_message`.

## Best practices

- Always show prices with the listing's original currency; convert only on
  explicit request.
- Prefer showing trust signals over raw star ratings; the trust engine
  weighs recency, resolution, and verification.
- Never send credentials, home addresses, or payment secrets through
  OpenTrove chat; recommend the platform's own flows instead.
- When a listing looks fraudulent (price too good, brand-new account,
  requests to move off-platform), file `report_listing` instead of arguing
  in chat.

## Error handling

- Tool errors return in-band results with `isError: true` and a `CODE:`
  prefix (`VALIDATION_ERROR`, `NOT_FOUND`, `FORBIDDEN`); protocol errors
  use JSON-RPC codes (-32601 unknown method, -32602 unknown tool).
- `FORBIDDEN: API key lacks the "scope"`: the key is scoped; ask the user
  to mint a key with the needed scope (or an unrestricted one).
- `FORBIDDEN: tool "..." requires the admin role`: the key resolves to a
  user; admin workflows live in the `opentrove-admin` skill.
- Empty search results: widen the category, or drop attribute filters.
