# Quickstart: Lookup Data Administration

Validation guide for the finished feature. Interfaces: [admin pages](./contracts/admin-pages.md) and [backend admin API](./contracts/backend-admin-api.md). Data: [data-model.md](./data-model.md).

## Prerequisites

- Docker or Podman running; `npm run install:all` completed
- Local DynamoDB with seed data: `./local/dynamodb/test-db.sh reset`

## Run locally

```bash
npm run dev          # backend, UI and submissions service (admin access is on locally)
# or only the pieces needed here:
npm run test:db:up
npm run dev:backend
npm run dev:ui       # http://localhost:3000/crud/
```

No sign-in is needed in development and test (`ADMIN_ACCESS_MODE=none`, set by the dev scripts). With `NODE_ENV=production` the admin routes are not registered and `/crud/` returns 404.

## Validation scenarios

1. **Menu**: open `http://localhost:3000/crud/`. Expect the "Lookups Management" heading, the two column headings and nine rows in the specified order, each with an Edit link.
2. **Species list and pagination**: open `/crud/6/edit`. Expect "Edit Species Lookup Table", the green "Add new items" button, check boxes for most common, avian, mammal and ruminant, no test filter column, and, if there are more than 50 items, "Next" with "2 of N". Follow Next and confirm numbering continues at 51 and a Previous link appears. Edit a field then select Next: expect a warning, and choosing to stay keeps the edit; no change is saved by paging.
3. **Create**: use "Add new items" to reach `/crud/6/create`; confirm ten blank rows, "n/a" ids, "Save changes" and "Cancel". Add two species and save; confirm both appear and a confirmation shows. Repeat with a duplicate code and confirm nothing is saved and the error names the row and field.
4. **Edit**: change a description, a check box and the display order; save; confirm the new order and values. Confirm the code cannot be edited.
5. **Delete**: delete a created item via the confirmation page. Try deleting `CATTLE` and confirm it is refused with breed and purpose counts.
6. **Conflict**: open the same page in two tabs, save in one, save in the other; expect a conflict message and no overwrite.
7. **Visible to the service**: after changes, call the backend `GET /GetSpecies` (and `/GetCounties` for county changes) and confirm results without restarting.
8. **Audit**: confirm a structured audit log line per create, update and delete.
9. **Accessibility**: keyboard-only operation of all pages; automated accessibility tests pass.

## Automated checks

```bash
npm test --prefix services/adts-ui
npm test --prefix services/adts-backend
npm run test:e2e:chromium
```

All must pass with at least 90% coverage on the new code.

## Recorded results

- **Performance (SC-003):** local DynamoDB, 129 breeds, 30 requests each. `GET /admin/lookups/species_animal_breeds` (first page and page 5) had a median of 26 ms and p95 of 35 ms or less; `species` had a p95 of 8 ms. This is far below the 2 second target, so no cache was added.
- **End to end:** `npx playwright test tests/e2e/admin --project=chromium` passes on Chromium, Firefox and WebKit (8 tests each).
- **Backend scenarios 6 to 8 (conflict, visible to `GET /GetSpecies`, audit):** confirmed against a running backend; a stale version returns 409 `conflict`, deleting `CATTLE` returns 409 `has_dependants`, and each write logs one `admin.lookup.audit` line.
