# Quickstart: Information Message Administration

Validation guide for the finished feature. See [contracts/](./contracts/) and [data-model.md](./data-model.md) for details.

## Prerequisites

- Node 24+ on PATH, Docker running (local DynamoDB).
- Seed file corrected to `"isDisabled": { "BOOL": false }` (see data-model.md).
- Dev stack running: `npm run dev` from the repo root (starts local DynamoDB seed, backend, UI; both services run with `ADMIN_ACCESS_MODE=none`).

## Manual scenarios

1. **Edit**: open `http://localhost:3000/information-messages`. Expect "Edit information message" with title "Service unavailable", content pre-filled, no type selected and the display box ticked. Choose Error, untick the box, Save. Expect "Information message saved"; reload and confirm the values persist.
2. **Validation**: clear Title, Save. Expect an error summary linking to Title and the other values kept.
3. **Sanitising**: enter title `<b>Hi</b><script>alert(1)</script>` and content with a line break and `<img src=x onerror=alert(1)>`. Save, reload. Expect no tags or script text stored, line break preserved.
4. **No changes**: Save again without changes. Expect "No changes to save".
5. **Create**: delete the item in local DynamoDB (or use an empty table), reload. Expect "Add information message" with empty fields. Complete and save. Reload shows the edit form and only one item exists.
6. **Access**: restart the UI and backend without `ADMIN_ACCESS_MODE=none` (or with `NODE_ENV=production`). Expect 404 for `/information-messages`.
7. **Landmarks**: on the edit page, in the saved, validation-error and backend-down states, run axe (or the browser accessibility checker) over the whole page. Expect no "All page content should be contained by landmarks" violation; Cancel and any back link sit inside a labelled `<nav>` or `<main>`.

## Automated checks

```bash
# Backend (from services/adts-backend)
node --experimental-vm-modules node_modules/jest/bin/jest.js tests/unit/informationMessage tests/routes

# UI (from services/adts-ui)
node --experimental-vm-modules node_modules/jest/bin/jest.js tests/routes/informationMessage tests/accessibility

# End to end (from repo root; stops using ports 3000, 3100, 3200, 3400)
npm run test:e2e:chromium
```

Expected: all pass, new-code coverage at least 90%, lint clean (`npx eslint .` in each service).
