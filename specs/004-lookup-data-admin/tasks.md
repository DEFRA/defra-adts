# Tasks: Lookup Data Administration

**Input**: Design documents in `/specs/004-lookup-data-admin/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Included. The constitution requires unit, integration and end-to-end tests, jest-axe accessibility checks and at least 90% coverage.

**Organization**: Grouped by user story. Paths are relative to the repository root. UI code is in `services/adts-ui/`, backend code in `services/adts-backend/`. No new services, packages, tables or ports.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 menu, US2 view/search/paginate, US3 create, US4 edit, US5 delete

---

## Phase 1: Setup

- [ ] T001 Add `ADMIN_ACCESS_MODE=none` to the local dev scripts and the Playwright web server settings in `package.json` and `playwright.config.js` (read both files first; do not set it for production deployment config)
- [ ] T002 [P] Document `ADMIN_ACCESS_MODE` (`none` | `oidc`, default unset = routes not registered in production) in `docs/` where service environment variables are described (and in `README.md` if it lists them)

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: admin access switch, per-type definitions, and the backend read path with the Dynamo repository.

- [ ] T003 [P] Create `services/adts-backend/src/adminAccess.js`: reads `ADMIN_ACCESS_MODE`; admin routes enabled only when mode is `none` and `NODE_ENV` is not `production`, or mode is `oidc` (not yet implemented: the service MUST fail at start-up with a clear "super-admin OIDC not implemented" message rather than start unprotected); in production with `none` or unset returns disabled
- [ ] T004 [P] Create `services/adts-ui/src/adminAccess.js` with the same rules as T003
- [ ] T005 [P] Create `services/adts-backend/src/data/lookups/definitions.js` from [data-model.md](./data-model.md): nine types with number, label, code (`age_categories`, `clinical_signs`, `counties`, `organic_environment`, `sex_groups`, `species`, `species_animal_breeds`, `species_animal_purposes`, `species_housings`), Dynamo type key, stored attributes, input type per field (text, boolean, integer, species select), species-scoped flag. Quote constraints (max lengths, required) verbatim from data-model.md
- [ ] T006 [P] Create `services/adts-ui/src/lookups/definitions.js` with the nine types' number, label, code and field list/input types, matching T005 (no Species `id` or `test_filter`; Organic Environment uses `forAvianSpecies`; Species Housings are not species-scoped)
- [ ] T007 Create `services/adts-backend/src/data/lookups/repository.js` using `referenceDataTable()` from `src/data/dynamo.js`: `listAll(type)` (query partition `REF#<TYPE>`, ordered by sort key), `findByCode(type, code[, speciesCode])` (ByCode index), and shared key builders for `PK`, `SK` (`ORDER#<nnnn>#<code>`, plus species code for breeds/purposes), `GSI1PK`, GSI2 (counties), GSI3 (avian types)
- [ ] T008 Create `services/adts-backend/src/routes/adminLookups.js` with `GET /admin/lookups` (menu list) and `GET /admin/lookups/{type}` (search by code or description, `page`, `pageSize` 50 or `all`, last page returned when beyond range, 404 unknown type, 400 invalid query) per [contracts/backend-admin-api.md](./contracts/backend-admin-api.md); registered from `services/adts-backend/src/app.js` only when T003 says enabled, with `auth: false`
- [ ] T009 [P] Create `services/adts-ui/src/backend/lookups.js`: client for the backend admin API (list types, list items, create, update, delete), sending `x-admin-user: unauthenticated`, mapping 400/404/409/503 to typed results, following the existing backend client conventions in `services/adts-ui/src/backend/`
- [ ] T010 In `services/adts-ui/src/auth.js` and `services/adts-ui/src/app.js`, register the `/crud` routes only when T004 says enabled and make them opt out of the practice-user sign-in (`auth: false`); verify the PVS `onPostAuth` / `onPreResponse` hooks tolerate requests with no credentials; add a base layout view `services/adts-ui/src/views/lookups/layout.njk` (reuse the existing layout)
- [ ] T011 [P] Backend unit tests in `services/adts-backend/tests/unit/adminAccess.test.js` and `services/adts-backend/tests/unit/lookups/{definitions,repository}.test.js` (production guard, key building, ordering)
- [ ] T012 [P] UI unit tests in `services/adts-ui/tests/unit/adminAccess.test.js` and `services/adts-ui/tests/unit/lookups/definitions.test.js`
- [ ] T013a [P] Production guard tests in both services: with `NODE_ENV=production` and `ADMIN_ACCESS_MODE` unset or `none`, `/crud/*` (UI) and `/admin/lookups*` (backend) return 404 and are not registered; `oidc` mode fails at start-up (A1). Place in `services/adts-ui/tests/routes/lookups/guard.test.js` and `services/adts-backend/tests/routes/adminLookups.guard.test.js`. Must pass before any user story work
- [ ] T013 [P] Backend route tests for `GET /admin/lookups` and `GET /admin/lookups/{type}` (search, paging, 404/400, not registered in production) in `services/adts-backend/tests/routes/adminLookups.list.test.js`

**Checkpoint**: backend read API works against local DynamoDB; UI has the access switch and client.

---

## Phase 3: User Story 1 - Menu (P1) 🎯 MVP

**Goal**: "Lookups Management" menu at `crud/` matching production.

**Independent Test**: open `/crud/`; heading, two columns, nine rows in order, each Edit link has the accessible name "Edit <label>".

- [ ] T014 [P] [US1] Route and view tests (rows, order, labels including "Species Housings", Edit link names and hrefs `crud/N/edit`, 404 for unknown N) in `services/adts-ui/tests/routes/lookups/menu.test.js`
- [ ] T015 [P] [US1] jest-axe accessibility test for the menu in `services/adts-ui/tests/accessibility/lookups-menu.test.js`
- [ ] T016 [US1] Implement `services/adts-ui/src/routes/lookups/menu.js` and `services/adts-ui/src/views/lookups/menu.njk` using the GOV.UK table, with a "Lookup Table" and "Lookup Table Code" column and an "Edit" link per row (visually hidden suffix naming the lookup); register in the UI route list

**Checkpoint**: MVP: administrators can reach every lookup type from the menu.

---

## Phase 4: User Story 2 - View, find and paginate (P1)

**Goal**: `crud/N/edit` lists items in order with search and 50-per-page pagination.

**Independent Test**: [quickstart.md](./quickstart.md) scenario 2: Species page shows boolean check boxes, no test filter, "Next" with "2 of N", numbering continues at 51, Previous on later pages.

- [ ] T017 [P] [US2] Route tests for `GET /crud/{N}/edit` (title "Edit <Type> Lookup Table", green "Add new items" linking `crud/N/create`, check boxes for booleans, number inputs for display order, species select for breeds/purposes, read-only code, row position numbering, search retained, pagination text and links, backend down shows error page) in `services/adts-ui/tests/routes/lookups/edit.get.test.js`
- [ ] T018 [P] [US2] Component tests for the pagination and field macros in `services/adts-ui/tests/component/lookups.test.js`
- [ ] T019 [P] [US2] jest-axe test for the edit page (labels include the row description) in `services/adts-ui/tests/accessibility/lookups-edit.test.js`
- [ ] T020 [P] [US2] Backend integration test of list/search/paging against the seeded local table in `services/adts-backend/tests/integration/adminLookups.list.test.js`
- [ ] T021 [P] [US2] Create `services/adts-ui/src/views/macros/lookupPagination.njk` (Previous/Next with "x of y", placed above Save changes and Cancel) and `services/adts-ui/src/views/macros/lookupField.njk` (input by type; labels include the row description)
- [ ] T022 [US2] Implement `GET /crud/{N}/edit` in `services/adts-ui/src/routes/lookups/edit.js` and `services/adts-ui/src/views/lookups/edit.njk`: search box, in-row table, red Delete links to `crud/N/delete`, hidden code, species code and `version` fields, "Save changes" button and "Cancel" link to the menu
- [ ] T023 [US2] Add the unsaved-changes warning: a small progressive-enhancement script in `services/adts-ui/src/client/` (extend the existing `services/adts-ui/src/client/all.js` bundle) that marks the form dirty on input and shows a confirm on Previous/Next/Add/Delete links plus `beforeunload`; use an in-page GOV.UK-styled warning (focus moved to it, announced to screen readers, with "Stay on this page" and "Leave without saving" actions) rather than relying only on the browser `confirm`; add a test in `services/adts-ui/tests/component/lookupsWarning.test.js` and cover it in the T040 keyboard path; paging never saves (FR-004b, R9)

**Checkpoint**: all nine lists browsable, searchable and paginated.

---

## Phase 5: User Story 3 - Create items (P1)

**Goal**: `crud/N/create` bulk-creates up to 10 items all-or-nothing.

**Independent Test**: create two items on Species and one invalid row; valid pair saves, invalid set saves nothing; new item appears on the edit page.

- [ ] T024 [P] [US3] Backend validation module `services/adts-backend/src/data/lookups/validation.js` (Joi): required code and description (name for Counties), maximum lengths and allowed values quoted from [data-model.md](./data-model.md), species link must exist for breeds/purposes, code unique within type (or within species), duplicate codes inside the same submission rejected
- [ ] T025 [P] [US3] Backend tests for validation and `POST /admin/lookups/{type}/items` (201, 400 with row/field errors and nothing saved, 409 duplicate_code, 503 dependency failure, audit event with user `unauthenticated` and timestamp) in `services/adts-backend/tests/unit/lookups/validation.test.js` and `services/adts-backend/tests/routes/adminLookups.create.test.js`
- [ ] T026 [P] [US3] UI route tests for `GET/POST /crud/{N}/create` (10 blank rows, "n/a" ids, blank rows ignored, all-or-nothing, error summary with row-and-field errors, values retained, redirect with confirmation, Cancel link) in `services/adts-ui/tests/routes/lookups/create.test.js`, plus jest-axe in `services/adts-ui/tests/accessibility/lookups-create.test.js`
- [ ] T027 [US3] Add `createItems` to `services/adts-backend/src/data/lookups/repository.js`: transactional write of all rows with `version: 0`, `updatedAt`, `updatedBy` and the correct index keys; display order defaults to the highest existing display order for the type plus one when left blank (see data-model.md)
- [ ] T028 [US3] Add `POST /admin/lookups/{type}/items` to `services/adts-backend/src/routes/adminLookups.js` with `x-admin-user` handling and structured audit log events (type, code, action, user, timestamp)
- [ ] T029 [US3] Implement `GET/POST /crud/{N}/create` in `services/adts-ui/src/routes/lookups/create.js` and `services/adts-ui/src/views/lookups/create.njk` ("Create <Type> Lookup Table Values", 10 rows, green "Save changes", "Cancel" link returning to `crud/N/edit` without saving); flash a confirmation on success

**Checkpoint**: new values are creatable; visible in the submission journeys without redeploy (FR-013, readers query per request).

---

## Phase 6: User Story 4 - Edit items (P2)

**Goal**: change description, display order and settings in place on the edit page; code is read-only.

**Independent Test**: tick "most common" on a Species and change a description; save; reload and see both; a stale save is rejected with a conflict message.

- [ ] T030 [P] [US4] Backend tests for `PUT /admin/lookups/{type}/items` (200 only changed rows written, audit event per change, 400 nothing saved, 404, 409 conflict on stale `version`, display order change re-keys the record) in `services/adts-backend/tests/routes/adminLookups.update.test.js` and `services/adts-backend/tests/integration/adminLookups.update.test.js`
- [ ] T031 [P] [US4] UI route tests for `POST /crud/{N}/edit` (checkbox absent = false, success redirect to same page and search with confirmation, validation and conflict re-render with values retained) in `services/adts-ui/tests/routes/lookups/edit.post.test.js`
- [ ] T032 [US4] Add `updateItems` to `services/adts-backend/src/data/lookups/repository.js`: conditional write on `version`, increment `version`, set `updatedAt`/`updatedBy`; when display order changes, delete and re-put in one transaction because the sort key embeds the order; keep GSI keys consistent
- [ ] T033 [US4] Add `PUT /admin/lookups/{type}/items` to `services/adts-backend/src/routes/adminLookups.js` with validation (T024) and audit events
- [ ] T034 [US4] Implement `POST /crud/{N}/edit` in `services/adts-ui/src/routes/lookups/edit.js`: map form rows to values (unticked check boxes = false), call the backend, redirect to the same page and search on success, re-render with an error summary on 400/409

**Checkpoint**: edits are saved safely with concurrency protection.

---

## Phase 7: User Story 5 - Delete items (P2)

**Goal**: delete with explicit confirmation; a species with breeds or purposes cannot be deleted.

**Independent Test**: delete a breed after confirming; try to delete a species with dependants and see the reason.

- [ ] T035 [P] [US5] Backend tests for `DELETE /admin/lookups/{type}/items` (204 with audit event, 404, 409 conflict, 409 has_dependants with counts) in `services/adts-backend/tests/routes/adminLookups.delete.test.js` and `services/adts-backend/tests/integration/adminLookups.delete.test.js`
- [ ] T036 [P] [US5] UI route tests for `GET/POST /crud/{N}/delete` (confirmation names the item, Cancel returns to the edit page, success redirect with confirmation, has_dependants and conflict messages) in `services/adts-ui/tests/routes/lookups/delete.test.js`, plus jest-axe for the confirmation page
- [ ] T037 [US5] Create `services/adts-backend/src/data/lookups/dependencies.js` counting breeds and purposes for a species code, and add `deleteItem` to `repository.js` (conditional on `version`)
- [ ] T038 [US5] Add `DELETE /admin/lookups/{type}/items` to `services/adts-backend/src/routes/adminLookups.js` with audit events
- [ ] T039 [US5] Implement `GET/POST /crud/{N}/delete` in `services/adts-ui/src/routes/lookups/delete.js` and `services/adts-ui/src/views/lookups/delete.njk`

---

## Phase 8: Polish and cross-cutting

- [ ] T040 [P] Playwright journey `tests/e2e/admin/lookups.spec.js` covering menu, paging with the unsaved-changes warning, create, edit, delete and the species-with-dependants refusal; run with the local DynamoDB reset (`./local/dynamodb/test-db.sh reset`)
- [ ] T040a Performance check for SC-003: time first-page and search requests (`/admin/lookups/species_animal_breeds` and `/crud/7/edit`) against the largest seeded list, expecting p95 under 2 seconds; if missed, add an in-memory per-type cache invalidated on every write in `services/adts-backend/src/data/lookups/repository.js`, or query by search/page instead of reading the whole partition. Record the result in `quickstart.md`
- [ ] T041 [P] Backend contract test checking responses match [contracts/backend-admin-api.md](./contracts/backend-admin-api.md) in `services/adts-backend/tests/contract/adminLookups.contract.test.js`
- [ ] T042 [P] Re-run the production guard tests (T013a) against the built containers or a production-mode start of each service, confirming `/crud/` and `/admin/lookups` return 404
- [ ] T043 Run lint and the Jest suites with coverage in `services/adts-ui` and `services/adts-backend` (at least 90%); fix gaps
- [ ] T044 Manual accessibility check (keyboard only, screen reader, 200% zoom) of all pages, and compare layout with the production screenshots
- [ ] T045 Run every scenario in [quickstart.md](./quickstart.md) end to end and update the doc if commands differ

---

## Dependencies and order

- Phase 1 then Phase 2 (blocks everything). T013a (production guard tests) must pass before any user story work.
- US1 depends only on Phase 2 (T010). US2 depends on Phase 2 and uses the menu links from US1 only for navigation.
- US3, US4 and US5 each depend on US2 (edit page, shared view and repository) and on T024 (validation, for US3 and US4). US3, US4 and US5 can proceed in parallel after US2 if the shared files (`repository.js`, `adminLookups.js`, `edit.js`) are coordinated, otherwise do them in order.
- Within a story: tests, then backend, then UI.
- Polish last.

## Parallel examples

- Phase 2: T003, T004, T005, T006, T009 together, then T011, T012, T013.
- US2: T017 to T021 together before T022.
- US3: T024, T025, T026 together.

## Implementation strategy

1. MVP: Phases 1, 2 and US1 (menu), then US2 (read-only browse) as the first demonstrable increment.
2. Add US3 (create), then US4 (edit), then US5 (delete).
3. Finish with Polish; the admin routes stay unregistered in production until super-admin sign-in exists.
