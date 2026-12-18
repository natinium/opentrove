# OpenTrove admin MCP tool reference (opentrove-mcp 0.2.0)

Admin tools require the actor's role to be `admin` or `moderator` (the
role travels with the API key's owner, not the key itself). All decisions
mirror the REST admin plane column-for-column, including audit rows.

## Tools

| Tool                       | Scope                | Arguments                                                                            | Returns                                                                                                                                       |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_moderation_queue`    | `moderation:queue`   | `limit` (1-100, default 25)                                                          | pending/flagged listings, risk-score ascending: `publicId`, `title`, `status`, `riskScore`, `riskReasons`, `similarityFlag`                   |
| `decide_listing`           | `moderation:resolve` | `listing`, `action` (`approve\|reject\|flag\|pause`), `note`                         | new `status`, `rejectionReason`, `auditPublicId` (`AUD-xxxxx`)                                                                                |
| `get_listing_risk`         | `risk:read`          | `listing`                                                                            | risk dossier: stored score/reasons/similarity, seller trust profile, last 10 audit rows for the listing                                       |
| `list_reports`             | `abuse:reports`      | `status` (`open\|resolved\|dismissed`), `severity` (`low\|medium\|high`), `limit`    | reports with listing context, resolver stamps                                                                                                 |
| `resolve_report`           | `abuse:reports`      | `reportId` (uuid or `RPT-xxxxx`), `status` (`resolved\|dismissed`), `resolutionNote` | updated report + audit row (`report.resolved` / `report.dismissed`)                                                                           |
| `list_users`               | `users:manage`       | `q` (name/handle/email), `role` (`user\|admin\|moderator`), `limit`                  | account rows: role, KYC, trust, banned + reason                                                                                               |
| `set_kyc_status`           | `kyc:badges`         | `userId` (uuid or handle), `status` (`unverified\|pending\|verified`)                | updated KYC + trust; `verified` floors trust at 85; audit row on the trust stream                                                             |
| `ban_user`                 | `users:manage`       | `userId`, `reason` (>= 4 chars), `days` (optional 1-365)                             | ban stamps (`banReason`, `banExpires`), live sessions revoked, audit row                                                                      |
| `unban_user`               | `users:manage`       | `userId`                                                                             | cleared ban metadata + audit row                                                                                                              |
| `platform_overview`        | `analytics:read`     | `{}`                                                                                 | KPIs: users (total/verified/banned), listings (by status), open reports, conversations/messages, favorites, active webhooks, 24h audit events |
| `list_audit_logs`          | `analytics:read`     | `stream` (`moderation\|billing\|trust`), `action` prefix, `limit`                    | audit rows: `publicId`, actor, action, summary, target, metadata                                                                              |
| `publish_announcement`     | plugin (admin)       | `message`, `linkUrl`, ... (plugin schema)                                            | the new live announcement                                                                                                                     |
| `get_current_announcement` | plugin (both)        | `{}`                                                                                 | `{ announcement \| null }`                                                                                                                    |

## Admin resources

| URI                         | Description                          |
| --------------------------- | ------------------------------------ |
| `opentrove://admin/reports` | all open abuse reports, newest first |

## Moderation decision semantics

- `approve` — listing goes live (`approved`), webhooks fire.
- `reject` — listing leaves circulation with your `note` surfaced to the
  seller as `rejectionReason` (the storefront shows it in My Listings).
- `flag` — keeps the listing out of the public feed pending another look.
- `pause` — temporary hold; reversible by a later `approve`.

## REST API v1 equivalents

Same behaviors as `/api/v1/admin/*` (OpenAPI 3.1): queue ==
`GET /api/v1/admin/moderation`, decisions == `POST /api/v1/admin/moderation/{id}/decide`,
reports == `/api/v1/admin/reports/{id}` (PATCH), KYC ==
`POST /api/v1/admin/users/{id}/kyc`, bans ==
`POST /api/v1/admin/users/{id}/ban`, KPIs == `GET /api/v1/admin/overview`,
audit == `GET /api/v1/admin/audit-logs`.
