# OpenTrove user MCP tool reference (opentrove-mcp 0.2.0)

All prices are minor units (cents). All listing references (`listing`,
`ref`) accept a uuid, an `AD-xxxxx` public id, or a slug. Tools are
invoked through MCP `tools/call`; errors come back as in-band results
with `isError: true` and a `CODE: message` text payload.

## Tools

| Tool                       | Scope                | Arguments                                                                                                                                                                                                                                                                                                                   | Returns                                                                                                                              |
| -------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `whoami`                   | any                  | `{}`                                                                                                                                                                                                                                                                                                                        | actor profile: `userId`, `handle`, `name`, `email`, `role`, `kycStatus`, `trustScore`, `auth` (via, key name, permissions), `counts` |
| `search_listings`          | `listings:search`    | `q`, `categorySlug`, `locationSlug`, `condition` (`brand_new\|like_new\|good\|fair\|for_parts\|not_applicable`), `minPriceCents`, `maxPriceCents`, `verifiedOnly`, `sellerId`, `attributes` (`{ key: { eq, gte, lte } }`), `sort` (`relevance\|featured\|newest\|price_asc\|price_desc\|popular`), `limit` (1-50), `cursor` | `total`, `nextCursor`, `items[]` with seller/category/location summaries                                                             |
| `get_listing`              | `listings:read`      | `listing`                                                                                                                                                                                                                                                                                                                   | full listing: images, attributes, seller, category, location; owners/staff also see non-public status + `rejectionReason`            |
| `get_seller_trust`         | `trust:read`         | `sellerId` or `sellerHandle`                                                                                                                                                                                                                                                                                                | trust profile + `stats` (active/sold/in-review counts)                                                                               |
| `create_listing`           | `listings:create`    | `title`, `description`, `categorySlug`, `priceCents` (nullable), `currency`, `condition`, `locationSlug`, `isNegotiable`, `priceSuffix`, `attributes` (per category schema), `images[]` (url, altText)                                                                                                                      | created listing summary: `status` (`pending\|approved\|flagged`), `riskScore`, `riskReasons`, `hooksRun`                             |
| `report_listing`           | any user             | `listing`, `reason` (>= 4 chars), `details`, `severity` (`low\|medium\|high`)                                                                                                                                                                                                                                               | filed report: `publicId` (`RPT-xxxxx`), `status: open`                                                                               |
| `list_saved_items`         | `saved-items:manage` | `{}`                                                                                                                                                                                                                                                                                                                        | watchlist rows with savedAt, price, seller handle/trust, category                                                                    |
| `save_listing`             | `saved-items:manage` | `listing`                                                                                                                                                                                                                                                                                                                   | `{ saved, listingId, publicId }` (idempotent; bumps savesCount)                                                                      |
| `unsave_listing`           | `saved-items:manage` | `listing`                                                                                                                                                                                                                                                                                                                   | `{ removed, listingId, publicId }`                                                                                                   |
| `list_conversations`       | `chat:read`          | `{}`                                                                                                                                                                                                                                                                                                                        | conversations as buyer or seller, last-activity order, listing context                                                               |
| `get_conversation`         | `chat:read`          | `conversationId`, `limit` (1-100)                                                                                                                                                                                                                                                                                           | conversation + ascending `messages[]`                                                                                                |
| `send_message`             | `chat:send`          | `conversationId` **or** `listing`, plus `body` (1-2000 chars)                                                                                                                                                                                                                                                               | `{ conversationId, message }`; buyers cannot open threads on their own listings                                                      |
| `get_current_announcement` | plugin (both roles)  | `{}`                                                                                                                                                                                                                                                                                                                        | `{ announcement: { message, linkUrl, ... } \| null }`                                                                                |

## Resources

| URI                      | Description                                          |
| ------------------------ | ---------------------------------------------------- |
| `opentrove://status`     | server identity, protocol versions, live counters    |
| `opentrove://categories` | category catalog with dynamic attribute schemas      |
| `announcement://current` | the live announcement bar                            |
| `listing://{ref}`        | one listing (same visibility rules as `get_listing`) |

## REST API v1 equivalents

The MCP layer wraps the same domain services as REST API v1
(`/api/v1/...`, OpenAPI 3.1 at `/api/v1/openapi.json`): search ==
`GET /api/v1/listings`, save == `POST /api/v1/favorites/{listingId}`,
chat == `/api/v1/conversations`, publish == `POST /api/v1/listings`.
MCP tool scopes map 1:1 to API-key permissions checked on REST routes.

## Typical JSON-RPC exchange

```json
--> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}
<-- {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-06-18","serverInfo":{"name":"opentrove-mcp"},"capabilities":{"tools":{},"resources":{}}}}
--> {"jsonrpc":"2.0","method":"notifications/initialized"}
--> {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search_listings","arguments":{"q":"macbook","limit":5}}}
<-- {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"{\"total\":2,...}"}]}}
```
