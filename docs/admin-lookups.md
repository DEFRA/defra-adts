# Lookup data administration

Super-admin pages for editing the DynamoDB reference data (age categories, clinical signs, counties, organic environment, sex groups, species, breeds, purposes, housings).

- Pages: `adts-ui` at `/crud/` (menu), `/crud/N/edit`, `/crud/N/create`, `/crud/N/delete`
- API: `adts-backend` at `/admin/lookups` (called only by `adts-ui`)
- Design: `specs/004-lookup-data-admin/`
- See also: [admin-information-message.md](./admin-information-message.md)

## `ADMIN_ACCESS_MODE`

Read by both `adts-ui` and `adts-backend`.

| Value | Behaviour |
|-------|-----------|
| `none` | Admin routes are registered without authentication. Only honoured when `NODE_ENV` is not `production`. Set by the local dev scripts and the Playwright web servers |
| `oidc` | Reserved for the super-admin OIDC sign-in. Not implemented: the service fails at start-up |
| unset | Admin routes are not registered (404) |

In production the routes are never registered until super-admin sign-in exists.
