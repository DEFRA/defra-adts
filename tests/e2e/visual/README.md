# Visual regression tests

The Playwright visual suite captures the dashboard and populated search-results page, then compares each screenshot with its approved baseline. It runs Chromium, Firefox, and WebKit at desktop (1365 × 900) and mobile (390 × 844) viewports on every relevant PR.

The suite starts the UI and a local submissions stub. The results page uses fixed synthetic records from `fixtures/submissions.js`; it does not use live, preprod, or production data.

## Run locally

From the repository root, install the browsers once with `npx playwright install chromium firefox webkit`, then run:

```bash
npm run test:e2e:visual
```

For a quicker Chromium-only check, use `npm run test:e2e:visual:chromium`. Open the visual report with `npm run test:e2e:visual:report`.

To update local baselines after reviewing an intentional visual change, run `npm run test:e2e:visual:update`. This generates baselines for your operating system.

## When a check fails

- **A page or card assertion fails:** check the UI, the deterministic fixture, and the local stub. The test may not have reached the expected state.
- **A screenshot comparison fails:** inspect the expected/actual/diff images in the Playwright report or CI artifacts. Fix unintended UI changes; for an intended design change, review and approve the new appearance before updating baselines.
- **A baseline is missing in CI:** the workflow generates Ubuntu screenshots and uploads them as `dashboard-visual-baselines-*`, then fails intentionally. Review the images, copy them into the matching `*-snapshots/` folders, commit them, and rerun the PR checks.
- **Updating CI baselines:** use the GitHub Actions **Generate visual baselines** workflow on the branch being changed. Download its artifact, review the images, commit the updated PNGs, and rerun the checks.

CI compares Ubuntu-specific baselines. Local macOS runs use separate macOS snapshots, so use the Ubuntu workflow when updating baselines for CI. Do not replace baselines just to make a failing test pass; confirm the visual change is intended first.
