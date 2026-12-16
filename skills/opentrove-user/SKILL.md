---

name: opentrove-user
description: Guides AI agents through OpenTrove buyer and seller workflows - searching marketplace listings, checking seller trust scores, saving items, messaging sellers, and drafting or managing ads via the OpenTrove MCP server and REST API. Use when a user wants to buy, sell, browse, or negotiate on an OpenTrove marketplace.
license: MIT
metadata:
version: 0.1.0
standard: agentskills.io/1.3.4
compat: - opentrove-mcp >= 0.2.0
---

# OpenTrove User Workflows (Buyers and Sellers)

This skill turns an AI agent into a capable OpenTrove marketplace user. It
covers browsing, buying, selling, and negotiating through the OpenTrove MCP
server (`opentrove-mcp`, user role) or the REST API v1.

## Prerequisites

- An OpenTrove deployment URL (for API usage) or a configured
  `opentrove-mcp` connection with the `user` role.
- Phase 1-2 of the platform roadmap cover the plumbing; MCP tools land in
  Phase 6. Until then, treat the tool names below as the reserved contract.

## Capabilities

- **Search listings** - `[MCP: listings:search]` / `GET /api/v1/listings`
  with full-text filters (category, price range, location, currency).
- **Read listings** - `[MCP: listings:read]` - fetch a listing with its
  category attribute schema, photos, and seller summary.
- **Check seller trust** - `[MCP: trust:read]` - inspect a seller's trust
  score, trade history, and verification (KYC) badges before negotiating.
- **Save items** - `[MCP: saved-items:manage]` - bookmark listings to a
  personal watchlist.
- **Message sellers** - `[MCP: chat:read]` / `[MCP: chat:send]` - ask
  questions and negotiate inside OpenTrove conversations.
- **Draft and manage ads** - `[MCP: ads:draft]` / `[MCP: ads:manage]` -
  create multi-step listings (category, attributes, media, pricing) and keep
  them updated.

## Workflow: buying

1. Clarify what the user wants (item, budget, currency, location).
2. Search listings with `listings:search`; present the top matches with
   price, currency, and location.
3. Before recommending a purchase, read the seller's `trust:read` report.
   Surface trade history and any unresolved reports.
4. If the user is interested, send the seller a first message via
   `chat:send` (polite, concrete questions, no personal data like phone
   numbers or addresses).
5. Save the shortlisted items with `saved-items:manage`.

## Workflow: selling

1. Collect the item details: title, category, condition, price, currency
   (USD / ETB / EUR / GBP are supported).
2. Draft the ad with `ads:draft`, filling the category's attribute schema
   (attributes are validated server-side against `@opentrove/core` schemas).
3. Add media via direct Vercel Blob uploads (Phase 4).
4. Publish with `ads:manage`, then monitor conversations via `chat:read`.

## Best practices

- Always show prices with the listing's original currency; convert only on
  explicit request using the live converter.
- Prefer showing trust signals over raw star ratings; the trust engine
  weighs recency, resolution, and verification.
- Never send credentials, home addresses, or payment secrets through
  OpenTrove chat; recommend the platform's own flows instead.
- When a listing looks fraudulent (price too good, brand-new account,
  requests to move off-platform), report it via `moderation` escalation to
  the admin skill instead of arguing in chat.

## Error handling

- `429` responses: back off exponentially; the platform rate-limits
  unauthenticated traffic aggressively.
- Missing scope errors: the session role is `admin`, not `user`; ask the
  user to reconnect with the user role.
- Empty search results: widen the category, or query the location's
  neighboring regions.
