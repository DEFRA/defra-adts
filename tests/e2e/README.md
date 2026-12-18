# ADTS end-to-end tests

Cross-service Playwright tests that drive the ADTS application through a real browser.

E2E is the top of the testing pyramid — slower and more expensive than unit, component or route tests. We keep this suite deliberately small and stable, focused on the user journeys that must work for ADTS to be useful. Everything else belongs in the per-service test folders inside `services/<service>/tests/`.

See [ADTS Test Strategy v1.3](../../docs/test-strategy/README.md) for how this layer fits into the overall approach.

## Folder structure

| Folder | What's in it | When it runs |
|---|---|---|
| `smoke/` | Application-level smoke checks — the service is up and the key pages render | Before promotion to Preprod, Prod, and on release pipelines |
| `journeys/` | Full user journeys that cross services (e.g. sick animal submission end-to-end) | On merge to main, nightly, pre-release |
| `dashboard/` | Dashboard page behaviours and user journeys | On every PR that touches UI, submissions service, or E2E config (see `.github/workflows/_e2e-tests.yml`) |
| `visual/` | Deterministic screenshot regression checks for the dashboard and search results | On pull requests that trigger E2E |
| `pages/` | Page Object files — selectors and page-level actions in one place | — |
| `fixtures/` | Reusable setup — test users, authenticated states. **Never store real credentials here.** | — |
| `utils/` | Shared helpers (e.g. `axe.js` for WCAG 2.2 AA accessibility checks) | — |
| `test-data/` | Static JSON data used by E2E tests | — |

## Prerequisites

From the repo root:

```bash
# One-off: install deps across root and every service
npm run install:all

# One-off: install Playwright browsers (Chromium is what CI uses)
npx playwright install chromium
```

Node version required: **24.x**.

The E2E suite requires Docker with the Compose plugin and host port `8000` available for DynamoDB Local. It uses synthetic local data and dummy AWS credentials; no AWS account or cloud credentials are required.

## Running tests locally

**From the repo root, not from `tests/e2e/`.** Playwright config lives at `./playwright.config.js`.

### The common commands

```bash
# Run the cross-service E2E suite (visual checks are listed separately below)
npm run test:e2e

# Run cross-service E2E in Chromium
npm run test:e2e:chromium

# Dashboard and results visual regression checks
npm run test:e2e:visual

# Chromium visual checks only
npm run test:e2e:visual:chromium

# After a visual run, open the visual report
npm run test:e2e:visual:report

# Playwright UI mode — step through, see traces, re-run from any step
npm run test:e2e:ui

# After a run, open the HTML report
npm run test:e2e:report
```

### Running a subset

```bash
# One folder (e.g. just smoke)
npx playwright test tests/e2e/smoke

# One dashboard behaviour
npx playwright test tests/e2e/dashboard/dashboard-submission-management.spec.js

# Draft continuation and cancellation flows
npx playwright test tests/e2e/dashboard/dashboard-draft-continue.spec.js
npx playwright test tests/e2e/dashboard/dashboard-draft-cancel.spec.js

# By test name
npx playwright test --grep "Dashboard filter persistence"
npx playwright test --grep "filters results by client and clinician"
```

### Debugging a failing test

```bash
# Watch the browser as the test runs
npx playwright test --grep "Dashboard filter persistence" --headed

# Step through interactively
npx playwright test --grep "filters results by client and clinician" --debug
```

## Local database and services

Before each Playwright invocation, global setup runs `local/dynamodb/test-db.sh up` and then `local/dynamodb/test-db.sh reset` once. The database stays running after the tests; stop it with `npm run test:db:down`.

Playwright auto-starts `adts-ui`, `adts-backend`, and `adts-submissions-service`. The UI and submissions service may be reused when already running locally. The backend is always started by Playwright with `DYNAMODB_ENDPOINT=http://localhost:8000`, `AWS_REGION=eu-west-2`, and dummy `local` credentials, so it cannot reuse a backend configured for cloud AWS. Leave port `3200` free and do not manually start the backend.

Playwright also starts the in-memory LIMS mock on port `8500`. If you want to
watch service logs, start the mock, UI, and submissions service manually in
separate terminals:

```bash
# Terminal A — in-memory LIMS mock on :8500
npm run mock:lims

# Terminal B — submissions service on :3100
PORT=3100 \
LIMS_BASE_URL=http://127.0.0.1:8500 \
LIMS_PREFIX=/LIMSRestAPi/ \
LIMS_ALLOW_HTTP=true \
npm start --prefix services/adts-submissions-service

# Terminal C — UI on :3000
PORT=3000 \
SESSION_SECRET=e2e-test-session-secret-with-at-least-32-characters \
BACKEND_SERVICE_URL=http://localhost:3200 \
npm start --prefix services/adts-ui

# Terminal C — run tests
npm run test:e2e
```

If you hit `ERR_CONNECTION_REFUSED` on `http://localhost:3000`, a service hasn’t come up — check that port isn’t already in use by something else (`lsof -tiTCP:3000`), and check each service was `npm install`ed. If Playwright cannot start the backend, check whether port `3200` is already in use.

## Accessibility checks

The dedicated `accessibility.spec.js` suite runs one axe check for each current user-facing page,
plus scans for interactive autocomplete, conditional-field, dynamic-field, and form-validation
states. Add new pages and important states there rather than duplicating axe scans in behaviour
tests.

The shared helper in `utils/axe.js` runs WCAG 2.0 A, 2.0 AA, 2.1 A, 2.1 AA, and 2.2 AA rulesets,
fails on any `critical` or `serious` violation, and reports findings by axe rule ID.

**Known exceptions:** the header-link WCAG 2.5.8 target-size finding is ignored only for targets inside `.govuk-header`. Its conditional-radios module also adds `aria-expanded` to the animal-address radio, which axe flags; only that exact attribute finding on that radio is ignored. Other rules and findings on these components remain checked.

## Mocks and test data

External dependencies are stubbed in `../tests/mocks/`:
- `tests/mocks/customer-identity/` — Customer Identity sign-in flow
- `tests/mocks/entra-id/` — Entra ID (staff auth)
- `tests/mocks/graph-api/` — Microsoft Graph lookups
- `tests/mocks/lims/` — LIMS adapter responses

Test fixtures and journey data live here under `fixtures/` and `test-data/`. Keep real customer data out of the repo — use realistic-looking fakes.

## Reports and artefacts

After every run:
- `playwright-report/` — interactive HTML report (open with `npm run test:e2e:report`)
- `test-results/` — screenshots, videos, traces for failed tests
- `test-results/junit.xml` — JUnit XML for CI / dashboards

Both folders are gitignored.

Visual screenshots use platform-specific Playwright baselines. The CI baselines
are generated on Ubuntu; see `tests/e2e/visual/README.md` for baseline
generation and update instructions.

In CI, the Playwright report is uploaded as a workflow artifact (`playwright-report` on failure, `playwright-report-success` on green runs — kept 7 and 3 days respectively).

## When to add a test here vs elsewhere

| Scenario | Where it goes |
|---|---|
| Pure function or helper logic | `services/<service>/tests/unit/` |
| Template rendering, GOV.UK component output | `services/<service>/tests/component/` |
| Hapi route handling, session, error paths | `services/<service>/tests/routes/` |
| Service-internal integration | `services/<service>/tests/integration/` |
| Contract or API-shape checks between services | `tests/api/` |
| User journey that spans UI → submissions service → UI | **Here** (`tests/e2e/journeys/`) |
| Dashboard page and functionality tests | **Here** (`tests/e2e/dashboard/`) |
| Smoke check against a deployed environment | **Here** (`tests/e2e/smoke/`) |

If a test can be written at a lower layer, prefer that — faster, cheaper, less flaky. E2E is for the behaviours only an end-to-end test can prove.

## When this suite runs in CI

Workflow: `.github/workflows/adts-services_build.yml` calls `.github/workflows/_e2e-tests.yml`.

Runs on push/PR to `main` when any of these E2E harness inputs change:
- `tests/e2e/**`
- `tests/mocks/**`
- `local/dynamodb/**`
- `playwright.config.js`
- `playwright.visual.config.js`
- Root `package.json` / `package-lock.json`
- `.github/workflows/adts-services_build.yml`, `.github/workflows/_e2e-tests.yml`, and `.github/workflows/visual-baselines.yml`

Changes limited to service source files do not run E2E automatically.

Also triggerable manually from Actions → E2E tests (Playwright) → Run workflow.

## Writing new tests

A quick checklist:
1. Does this test actually need E2E, or could it be a route / component test? (See layering table above.)
2. Pick the right folder — `smoke/`, `journeys/`, or `dashboard/`.
3. Use a Page Object from `pages/` if you're interacting with the dashboard; add one if you're exercising a new page.
4. Prefer `getByLabel`, `getByRole`, `getByText` over CSS/XPath selectors — accessible selectors are more stable and test accessibility by default.
5. Add each new user-facing page to `accessibility.spec.js`; keep axe scans out of individual behaviour tests.
6. Keep assertions user-visible: `getByLabel('Status').toHaveValue('draft')` not `.app-status-dropdown[value="draft"]`.
7. Keep test names focused on the page and behaviour; do not include story tags or acceptance-criteria IDs.