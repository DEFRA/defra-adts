# Visual regression tests

The visual suite captures these pages at desktop and mobile viewports in
Chromium, Firefox, and WebKit:

- Dashboard: layout, search results, and draft cancellation confirmation
- Client details: empty layout; with a client selected and animals at the same
  or a different address; create and edit client address; create and edit
  animal address; validation errors for the client details and create/edit
  address pages
- Animal details (species): layout, with a species selected, and validation
  errors
- Animal details (cattle): layout, filled in, and validation errors
- Clinical history: layout, filled in, same-case contact details, and validation errors
- Choose tests: layout; manual search and recommendation workflows with tests added to the basket; empty-basket validation for both advice choices
- Basket: empty layout, workflow with tests added, and empty-basket/missing-sample-type validation errors
- Delivery address: layout and address-loading error

It runs the UI against a small deterministic backend mock,
so it does not depend on DynamoDB or the shared LIMS test data.

Run the suite from the repository root:

```bash
npm run test:e2e:visual
npm run test:e2e:visual:chromium
```

Visual screenshots are platform-specific. CI uses Ubuntu baselines. To update
them locally, run `npm run test:e2e:visual:update`; this creates baselines for
the current operating system. For CI baselines, run the **Generate visual
baselines** workflow from GitHub Actions and download its artifact. Review the
screenshots before committing them.

The first pull request run bootstraps missing Ubuntu baselines and uploads them
as an artifact, then fails until the reviewed Linux screenshots are committed.
Subsequent pull request runs compare screenshots against those committed
baselines.

The visual Playwright config starts its own UI and backend mock on ports 3001
and 3201. It does not use the cross-service E2E global setup.
