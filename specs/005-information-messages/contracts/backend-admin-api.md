# Contract: Backend Admin API (adts-backend)

Internal interface called only by `adts-ui`. JSON. Registered only when admin access is enabled (same rule as the lookup admin API). The UI sends `x-admin-user` for the audit trail.

## GET /admin/information-message

Returns the stored message in form terms.

**200**

```json
{
  "title": "Service unavailable",
  "content": "The service is currently unavailable",
  "messageType": null,
  "displayOnLoginPage": true
}
```

- `messageType` is `"Information"`, `"Error"` or `null` (stored value missing or the legacy `INFORMATION_MESSAGE`).
- `displayOnLoginPage` is `!isDisabled`; `true` when `isDisabled` is missing or not a boolean.

| Status | Body |
|--------|------|
| 404 | `{ "category": "not_found" }` when no message exists (the UI shows the "Add" form) |
| 503 | `{ "category": "dependency_unavailable" }` |

## PUT /admin/information-message

Create or update the single message. Body:

```json
{ "title": "...", "content": "...", "messageType": "Error", "displayOnLoginPage": false }
```

Processing order: sanitise `title` and `content`, then validate, then write.

| Status | Body | When |
|--------|------|------|
| 201 | `{ "result": "created", "title": "...", "content": "..." }` | No message existed (conditional create succeeded) |
| 200 | `{ "result": "updated", "title": "...", "content": "..." }` | Stored values differed and were updated |
| 200 | `{ "result": "unchanged" }` | Submitted values equal stored values; nothing written |
| 400 | `{ "category": "validation_error", "errors": [{ "field": "title", "reason": "required" }] }` | See below |
| 409 | `{ "category": "conflict" }` | Create raced with another create; the UI reloads in edit mode |
| 503 | `{ "category": "dependency_unavailable" }` | Data store failure |

Validation errors: `field` is `title`, `content`, `messageType` or `displayOnLoginPage`; `reason` is `required`, `too_long` (with `max`) or `invalid`. All failing fields are reported together.

Write rules: update changes only `title`, `description`, `type`, `isDisabled` and `updated_at`. Create writes `PK`, `SK` (`ID#1`), `type`, `title`, `description`, `isDisabled`, `index` (1), `created_at`, `updated_at`.

An audit line is logged for each create or update: `{ "event": "admin.informationMessage.audit", "action": "create|update", "fields": ["title", "type"], "user": "...", "timestamp": "..." }`. Message text is not logged.
