# Tasks: Information Message Administration

**Input**: Design documents in `/specs/005-information-messages/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Included. The constitution requires unit, integration and end-to-end tests, jest-axe accessibility checks and at least 90% coverage for new code.

**Organization**: Grouped by user story. Paths are relative to the repository root. UI code is in `services/adts-ui/`, backend code in `services/adts-backend/`. No new services, packages, tables or ports.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 edit the message, US2 create when none exists, US3 super-admin only, US4 safe handling of entered text

---

## Phase 1: Setup

- [X] T001 Correct `local/dynamodb/seed/adts-ref-data-info-messages.json` to use a DynamoDB boolean for `isDisabled`; set the initial message `type` to `Information` in the local and non-production test seeds so the form opens with a valid selection. Keep legacy `INFORMATION_MESSAGE` handling covered by tests, and confirm `local/dynamodb/init.sh` still seeds the local record (research R6)

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: the sanitiser, validation and the data module that every story uses.

- [X] T002 [P] Create `services/adts-backend/src/data/informationMessage/sanitise.js`: plain-text sanitiser per research R4. Normalise `\r\n` and `\r` to `\n`; remove control characters except `\n`; remove HTML tags repeatedly until the value stops changing; then remove every remaining `<` and `>`; trim. Export a function taking a string (non-strings become an empty string)
- [X] T003 [P] Create `services/adts-backend/src/data/informationMessage/validation.js` with constants `TITLE_MAX = 150`, `CONTENT_MAX = 1000`, `MESSAGE_TYPES = ['Information', 'Error']` and a function that sanitises `title` and `content` first, then validates (`title` required, max 150; `content` required, max 1000; `messageType` required and one of `Information`/`Error`; `displayOnLoginPage` boolean). Return the cleaned values and all failing fields as `{ field, reason: 'required' | 'too_long' | 'invalid', max? }` per [contracts/backend-admin-api.md](./contracts/backend-admin-api.md)
- [X] T004 Create `services/adts-backend/src/data/informationMessage/repository.js` using the existing document client helpers in `services/adts-backend/src/data/dynamo.js` and `referenceDataTable()`: `getMessage()` (get `PK=REF#INFORMATION_MESSAGE`, `SK=ID#1`, map to `{ title, content, messageType, displayOnLoginPage }` where a stored `type` other than `Information`/`Error` gives `messageType: null` and a missing or non-boolean `isDisabled` gives `displayOnLoginPage: true`, `displayOnLoginPage = !isDisabled`); `createMessage()` (conditional put with `attribute_not_exists(PK)`, writes `PK`, `SK`, `type`, `title`, `description`, `isDisabled`, `index` 1, `created_at`, `updated_at` ISO UTC; a failed condition throws a `ConflictError`); `updateMessage()` (update expression setting only `title`, `description`, `type`, `isDisabled`, `updated_at`, with `attribute_exists(PK)`; all other attributes untouched). Message text MUST NOT be logged
- [X] T005 [P] Backend unit tests in `services/adts-backend/tests/unit/informationMessage/sanitise.test.js` and `validation.test.js`: script tags, event-handler attributes, nested tags such as `<<script>script>`, plain text with punctuation unchanged, line breaks preserved, control characters removed, empty-after-cleaning rejected, whitespace-only rejected, "temperature > 40" stored as "temperature  40" (angle brackets removed, a documented trade-off), boundary lengths 150/151 and 1000/1001 counted after cleaning, invalid type rejected, all failing fields reported together
- [X] T006 [P] Backend unit tests in `services/adts-backend/tests/unit/informationMessage/repository.test.js` (mock the document client, as in `tests/unit/lookups/repository.test.js`): mapping rules for legacy `type`, missing/non-boolean `isDisabled`, inversion; conditional create; update sets only the five listed attributes; conflict mapped to `ConflictError`

- [X] T006a In `services/adts-ui/src/auth.js`, extend `isAdminPath` so `/information-message` (and nothing else under similar prefixes) bypasses the practice-user sign-in only when admin access is enabled; confirm the PVS hooks tolerate requests with no credentials (as for `/crud`). Required before any UI route can be reached under live auth

**Checkpoint**: sanitiser, validation and repository tested in isolation; sign-in bypass in place.

---

## Phase 3: User Story 1 - Edit the information message (Priority: P1) 🎯 MVP

**Goal**: A super-admin opens `/information-message`, sees the stored message in the production-style form, changes it and saves.

**Independent Test**: With the seeded record, open `/information-message`, change title, content, type and the display box, save, reload, and confirm the values persist and `isDisabled` is the inverse of the box.

- [X] T007 [US1] Create `services/adts-backend/src/routes/adminInformationMessage.js` with `GET /admin/information-message` and `PUT /admin/information-message` per [contracts/backend-admin-api.md](./contracts/backend-admin-api.md): `auth: false`; PUT sanitises then validates (T003), returns 400 with all field errors, compares cleaned values with the stored message and returns `{ result: "unchanged" }` without writing when identical (a null `messageType` or missing `isDisabled` always counts as different), otherwise updates (200 `updated`); 404 on GET when nothing is stored; 503 on data-store failure; audit log line `admin.informationMessage.audit` with field names only, user from `x-admin-user` (reuse the `adminUser` approach in `src/routes/adminLookups.js`). Register it in `services/adts-backend/src/app.js` inside the existing `adminAccess.enabled` block
- [X] T008 [P] [US1] Backend route tests in `services/adts-backend/tests/routes/adminInformationMessage.test.js`: GET returns mapped values; legacy type gives `messageType: null`; PUT updated, unchanged, 400 with multiple field errors, 503; only edited attributes written; audit line has no message text
- [X] T009 [US1] Create `services/adts-ui/src/backend/informationMessage.js`: `getInformationMessage()` and `saveInformationMessage(values)` calling `${BACKEND_SERVICE_URL}/admin/information-message` with `x-admin-user`, returning typed results (`ok`, `notFound`, `validation` with errors, `conflict`, `unavailable`), following `services/adts-ui/src/backend/lookups.js`
- [X] T010 [US1] Create the form view `services/adts-ui/src/views/information-message/index.njk` per [contracts/admin-page.md](./contracts/admin-page.md): `<h1>` ("Edit information message"), GOV.UK error summary, "Title" text input (`title`), "Content" textarea (`content`), inline radios with legend "What type of message is this?" (`messageType`: `Information`, `Error`, none selected when null), single checkbox "Display message on home page" (`displayOnLoginPage`, value `true`), green "Save changes" button, "Cancel" link to `/information-message`, confirmation banner. Use Nunjucks autoescape; no `| safe`. Use only govuk-frontend macros (`govukInput`, `govukTextarea`, `govukRadios` with inline class, `govukCheckboxes`, `govukButton`, `govukErrorSummary`, `govukNotificationBanner`) and extend the existing layout, following the markup of the feature 004 lookup views in `services/adts-ui/src/views/lookups/`. Every element, including the Cancel link, the confirmation banner and any back link, MUST sit inside a landmark: do not put anything in the `beforeContent` block unless it is wrapped in `<nav aria-label="...">`, as was needed for the lookup pages
- [X] T011 [US1] Create `services/adts-ui/src/routes/informationMessage.js`: `GET /information-message` (render edit form from T009; 503 shows a "could not load" message and no form) and `POST /information-message` (parse `title`, `content`, `messageType`, `displayOnLoginPage` where an absent checkbox means false and the checkbox is only ever parsed as true or false; call save; `updated` redirects to GET with "Information message saved"; `unchanged` with "No changes to save"; 400 re-renders with error summary, a message per field, entered values kept, status 400; 503 re-renders with "We could not save the message. Try again." and values kept). Use the exact error texts in the contract. Register in `services/adts-ui/src/app.js` inside the existing `getAdminAccess().enabled` block with `auth: false`, using the same flash/confirmation approach as `src/routes/lookups/`
- [X] T012 [P] [US1] UI route tests in `services/adts-ui/tests/routes/informationMessage/informationMessage.test.js` (mock `src/backend/informationMessage.js`, following `tests/routes/lookups/helpers.js`): form shows stored values and selected type; legacy type leaves both radios unselected; box ticked when `displayOnLoginPage` true and unticked when false; POST with unticked box sends `displayOnLoginPage: false`; 400 re-render keeps entered values and shows summary linking to fields; unchanged shows "No changes to save"; 503 keeps values; Cancel link target
- [X] T013 [P] [US1] Accessibility test in `services/adts-ui/tests/accessibility/informationMessage.test.js`: jest-axe on `document.documentElement` (not just `main`) with the `region` rule enabled ("All page content should be contained by landmarks"), for the loaded form, the error state and the load-failure state

**Checkpoint**: an existing message can be edited end to end (MVP).

---

## Phase 4: User Story 2 - Create the message when none exists (Priority: P1)

**Goal**: With no stored message, the same form creates it; a second message is never created.

**Independent Test**: Remove the record, open the page, complete and save, reload, and confirm the edit form with the saved values and exactly one item.

- [X] T014 [US2] Extend `PUT /admin/information-message` in `services/adts-backend/src/routes/adminInformationMessage.js`: when nothing is stored, create via `createMessage()` (201 `created`); a `ConflictError` returns 409 `{ category: "conflict" }`; audit line `create`
- [X] T015 [US2] Extend `services/adts-ui/src/routes/informationMessage.js` and `src/views/information-message/index.njk`: on a 404 from GET render heading "Add information message", empty Title and Content, no type selected and the display box ticked; `created` redirects to GET with "Information message created"; 409 redirects to GET with a notice that the message already exists
- [X] T016 [P] [US2] Add tests: backend create (201), 409 on lost race, missing fields rejected and nothing written, defaults written (`index` 1, timestamps) in `services/adts-backend/tests/routes/adminInformationMessage.test.js`; UI add-form heading, empty fields, ticked default, created confirmation and 409 handling in `services/adts-ui/tests/routes/informationMessage/informationMessage.test.js`; add-form axe check to `services/adts-ui/tests/accessibility/informationMessage.test.js`

- [X] T016a [P] [US2] Backend integration test `services/adts-backend/tests/integration/informationMessage.test.js` against local DynamoDB, following the other backend integration tests: conditional create succeeds once and a second create returns `ConflictError`; update changes only `title`, `description`, `type`, `isDisabled` and `updated_at` and leaves `index` and `created_at` intact; two updates in a row show the last one wins; legacy `type` and missing `isDisabled` read back as `messageType: null` and `displayOnLoginPage: true`

**Checkpoint**: first save in an empty environment works and is idempotent.

---

## Phase 5: User Story 3 - Restrict the page to super-admins (Priority: P1)

**Goal**: Only the admin access rules allow the page and endpoint; nothing is shown otherwise.

**Independent Test**: With `NODE_ENV=production` or `ADMIN_ACCESS_MODE` unset, `/information-message` and `/admin/information-message` return 404 and show no content; in development with `ADMIN_ACCESS_MODE=none` they work without sign-in (the bypass itself is T006a). Until super-admin sign-in exists, the testable access rule is this admin access switch.

- [X] T018 [P] [US3] Guard tests: UI `services/adts-ui/tests/routes/informationMessage/guard.test.js` and backend `services/adts-backend/tests/routes/adminInformationMessage.guard.test.js`: with `NODE_ENV=production` and mode unset or `none`, GET and POST return 404 and no message content appears; with admin access enabled the routes respond; the sign-in bypass does not apply to other paths such as `/information-message-x`

**Checkpoint**: the feature is invisible unless admin access is enabled.

---

## Phase 6: User Story 4 - Safe handling of entered text (Priority: P2)

**Goal**: Stored and redisplayed text contains no executable markup and keeps line breaks.

**Independent Test**: Save script and HTML in title and content, reload, and confirm nothing executable is stored or shown, with line breaks kept.

- [X] T019 [P] [US4] Backend route tests in `services/adts-backend/tests/routes/adminInformationMessage.test.js`: a PUT containing script tags, event-handler attributes and nested tags is written to the repository sanitised; content with line breaks is stored with `\n`; a title that is only markup is rejected as `required`; the 200/201 response returns the cleaned `title` and `content`
- [X] T020 [P] [US4] UI route test in `services/adts-ui/tests/routes/informationMessage/informationMessage.test.js`: a stored value containing `<script>` is rendered escaped in the form (autoescape), and the page contains no unescaped script element

**Checkpoint**: sanitising verified at both layers.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T021 [P] Playwright journey `tests/e2e/admin/information-message.spec.js`, following `tests/e2e/admin/lookups.spec.js`: edit and save with a chosen type and the display box unticked; reload and confirm values; script-injection input stored clean; save with no changes; validation errors on an empty title; add flow after deleting the record in local DynamoDB (via the existing e2e data helpers). Add the page to the axe checks in `tests/e2e/accessibility.spec.js` (creating an admin-page entry if none exists), scanning the whole document so the `region` landmark rule runs
- [X] T022 [P] Document the page in `docs/` where the lookup admin pages are described (and `README.md` if it lists admin pages): route, access rule, field mapping to stored attributes, sanitising behaviour and that `type` now holds `Information`/`Error`
- [ ] T023 Run lint and the full suites: `npx eslint .` in each service, `node --experimental-vm-modules node_modules/jest/bin/jest.js` in `services/adts-backend` and `services/adts-ui` with coverage, and `npm run test:e2e:chromium` from the repo root (stop the dev stack first). Confirm at least 90% coverage on the new files and fix Sonar-style issues up front (named arrow functions, no magic numbers, no nested template literals, no nested ternaries)
- [ ] T024 Walk through [quickstart.md](./quickstart.md) manually, including the keyboard-only and screen-reader pass for the form and a landmarks check (for example the browser accessibility tree or axe DevTools reporting no "region" violations), and record the result in the change review

---

## Dependencies & Execution Order

- **Phase 1** has no dependencies. **Phase 2** blocks all stories (T002 and T003 in parallel, T004 after T003 for shared constants, T005 and T006 after their targets).
- Test stages run in order: unit, then integration (T016a), then e2e (T021).
- **US1** (T007 to T013) needs Phase 2, including T006a. Within US1: T007 before T008 and T009; T009 and T010 before T011; T012 and T013 after T011.
- **US2** (T014 to T016) extends US1 files, so start after US1.
- **US3** (T018) can start after T011 and run in parallel with US2.
- **US4** (T019, T020) needs T007 and T011; can run in parallel with US2 and US3.
- **Polish** after all stories.

### Parallel opportunities

- Phase 2: T002 with T003, then T005 with T006.
- US1: T008 with T009 and T010; T012 with T013.
- After US1: US2, US3 and US4 tasks touch different test files except T016/T019 (same backend route test file, so sequence those two).

## Implementation Strategy

- **MVP**: Phases 1, 2 and US1. An administrator can edit the existing message, sanitised, behind the admin switch.
- **Increment 2**: US2 (create) and US3 (explicit guard tests and bypass), which make the page safe and complete for empty environments and production.
- **Increment 3**: US4 verification tests, e2e, docs and the full quality gate.
