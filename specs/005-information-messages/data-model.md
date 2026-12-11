# Data Model: Information Message Administration

## Stored record (table `adts-reference-data`)

| Attribute | Type | Edited here | Notes |
|-----------|------|-------------|-------|
| `PK` | String | No | `REF#INFORMATION_MESSAGE` |
| `SK` | String | No | `ID#1` (fixed; only one message) |
| `type` | String | Yes | `Information` or `Error`. Legacy value `INFORMATION_MESSAGE` means "not chosen" |
| `title` | String | Yes | Sanitised plain text, 1 to 150 characters |
| `description` | String | Yes | The Content. Sanitised plain text, 1 to 1000 characters, `\n` line breaks |
| `isDisabled` | Boolean (`BOOL`) | Yes | Inverse of the "Display custom message on login page" box |
| `index` | Number | No | Preserved; `1` on create |
| `created_at` | String | No | Preserved; ISO 8601 UTC on create |
| `updated_at` | String | Set on save | ISO 8601 UTC, written on every changing save |

Any other attributes present on the item are left untouched.

## Form model (UI and API shape)

| Field | Type | Rules |
|-------|------|-------|
| `title` | string | Sanitise, then required, max 150 |
| `content` | string | Sanitise, then required, max 1000, line breaks preserved |
| `messageType` | `Information` \| `Error` | Required |
| `displayOnLoginPage` | boolean | Defaults to true on an empty (create) form; stored as `isDisabled = !displayOnLoginPage` |

## State transitions

```text
no record ──PUT valid──▶ record created (index=1, created_at, updated_at)
record ──PUT valid, differs──▶ record updated (updated_at changed)
record ──PUT valid, identical──▶ unchanged (no write, "no changes")
any ──PUT invalid──▶ nothing stored (400 with field errors)
```

"Identical" compares the sanitised submitted values with the stored title, description, type and the derived `isDisabled`. A stored legacy type or missing `isDisabled` always counts as different from a valid submission.

## Seed data correction

`local/dynamodb/seed/adts-ref-data-info-messages.json`: change `"isDisabled": { "B": false }` to `"isDisabled": { "BOOL": false }`. Optionally set `type` to `Error` or `Information` so local data starts with a chosen type; otherwise the form starts with no type selected (spec User Story 1, scenario 8).
