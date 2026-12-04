# Contract: Backend Admin API (adts-backend)

Internal interface called only by `adts-ui`. JSON. `{type}` is a lookup table code from the menu (for example `species`). Registered only when admin access is enabled (see research R2). The UI sends `x-admin-user` (value `unauthenticated` until sign-in exists) for the audit trail.

## GET /admin/lookups

Returns the nine types in menu order.

```json
[{ "number": 1, "label": "Age Categories", "code": "age_categories" }]
```

## GET /admin/lookups/{type}?page=1&search=&pageSize=50

`search` is not exposed by the admin pages; the UI uses it only to look up one item by code for the delete confirmation.

```json
{
  "type": "species",
  "label": "Species",
  "fields": [{ "name": "description", "input": "text" }, { "name": "isAvian", "input": "boolean" }],
  "page": 1, "pageCount": 5, "pageSize": 50, "total": 231,
  "items": [
    {
      "position": 1, "code": "CATTLE", "version": 0,
      "values": { "description": "Cattle", "mostCommon": true, "isAvian": false, "isMammal": true, "isRuminant": true, "index": 0 }
    }
  ]
}
```

Breeds and purposes items also carry `speciesCode`. A page beyond the last returns the last page. Errors: 404 unknown type, 400 invalid query.

## POST /admin/lookups/{type}/items

Bulk create. Body: `{ "items": [ { "code": "...", "values": { ... } } ] }` (1 to 10).

| Status | Body |
|--------|------|
| 201 | `{ "created": 2 }` |
| 400 | `{ "category": "validation_error", "errors": [{ "row": 3, "field": "code", "message": "..." }] }` (nothing saved) |
| 409 | `{ "category": "duplicate_code", "errors": [...] }` |

## PUT /admin/lookups/{type}/items

Bulk update of the rows on a page. Body: `{ "items": [ { "code": "...", "speciesCode": "...", "version": 3, "values": { ... } } ] }`. Only changed rows are written.

| Status | Body |
|--------|------|
| 200 | `{ "updated": 4 }` |
| 400 | validation errors as above (nothing saved) |
| 404 | `{ "category": "not_found", "errors": [{ "code": "..." }] }` |
| 409 | `{ "category": "conflict", "errors": [{ "code": "..." }] }` |

## DELETE /admin/lookups/{type}/items?code=&speciesCode=&version=

| Status | Meaning |
|--------|---------|
| 204 | Deleted |
| 404 | Item not found |
| 409 | `{ "category": "conflict" }` version changed, or `{ "category": "has_dependants", "dependants": { "species_animal_breeds": 12, "species_animal_purposes": 4 } }` |

## Cross-cutting

- Every successful write logs an audit event (type, code, action, user, timestamp) and sets `updatedAt`/`updatedBy` on the record.
- Data store failures return 503 with `{ "category": "dependency_unavailable" }`; no partial change is made.
- Species code options for breeds and purposes come from `GET /admin/lookups/species?pageSize=all` (returns every species, used to populate the selection).
