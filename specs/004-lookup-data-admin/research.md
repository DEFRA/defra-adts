# Research: Lookup Data Administration

All Technical Context items were resolved from the existing repository; no unknowns remain.

## R1. Where do the pages live?

- **Decision**: Add the pages to the existing `adts-ui` (under `/crud`) and the data operations to the existing `adts-backend` (under `/admin/lookups`). No new services.
- **Rationale**: Direct instruction from the team. The backend already owns all DynamoDB access, and the UI already has the page layout, GOV.UK components and test setup. Admin code is isolated in dedicated route, view and data modules.
- **Alternatives**: a separate admin service (rejected by the team: extra deployable, pipeline and port); the UI reading DynamoDB directly (duplicates data access and bypasses backend rules).

## R2. Unauthenticated now, authenticated later

- **Decision**: An `ADMIN_ACCESS_MODE` setting read by both services (`none` | `oidc`). The admin routes opt out of the practice-user sign-in (`auth: false`) and are registered only when the mode is `none` and `NODE_ENV` is not `production`, or when mode is `oidc` (a later feature that adds the super-admin identity provider). In production with mode `none` or unset, the admin routes are not registered and return 404. All admin routes are registered through one function, so adding the OIDC provider later does not change the pages. The existing practice sign-in hooks (session and PVS handling) must be verified to tolerate admin routes that have no practice credentials.
- **Rationale**: Honours the decision to defer sign-in without risking an open production deployment, and without stopping the practice service from starting.
- **Alternatives**: failing start-up in production (would block deploys of the practice service); a shared secret header (throw-away work); leaving it open everywhere (unacceptable risk).

## R3. Reading and paginating lists

- **Decision**: The backend reads the whole partition `REF#<TYPE>` (following DynamoDB's 1 MB page boundaries), applies search in memory, then slices 50 items per page and returns total count and page count.
- **Rationale**: The largest list is a few thousand small items, so this is fast and makes "N of M" and search-with-pagination exact. It matches how existing readers already query reference data.
- **Alternatives**: cursor-based DynamoDB pagination (cannot give "2 of 5" or random page jumps); a search index (overkill).

## R4. Item identity and display order

- **Decision**: Identity is the type plus the code (plus species code for breeds and purposes). The sort key embeds the display order (`ORDER#<nnnn>#<code>`), so changing display order or code-affecting fields is done as a delete-and-put in a single transaction. The "id" column on the pages is the row's position in the current order, not a stored value.
- **Rationale**: Stored data has no numeric id; sort keys must stay in step with display order for existing readers.
- **Alternatives**: introduce a numeric id attribute (not in stored data; spec says not to show one); stop embedding order in the sort key (breaks existing readers).

## R5. Concurrency

- **Decision**: Add an additive `version` number to each record. Updates and deletes carry the version they loaded and are conditional on it; records without a version count as version 0. A failed condition returns a conflict, shown as "this item has been changed or deleted by someone else, reload and try again".
- **Rationale**: Implements FR-012 without a lock table or changing key structure. Existing readers ignore the extra attribute.
- **Alternatives**: last-write-wins (rejected by spec); lock items in the same partition (would pollute existing partition-wide queries).

## R6. Code uniqueness

- **Decision**: Check the ByCode index (scoped by species for breeds and purposes) and the other rows in the same submission before writing; the write itself is a transaction so a bulk create is all-or-nothing.
- **Rationale**: Keys include the display order, so key conditions alone cannot enforce unique codes. A small race window between check and write is accepted for a handful of super-admin users.
- **Alternatives**: unique-code lock items (pollutes partition queries); changing key design (breaking).

## R7. Maintaining index attributes

- **Decision**: One definition per type lists which index attributes it uses (ByCode for all; ByName for types that carry it today; ByAvian where present). The repository rebuilds these on every create and update so records stay queryable by existing readers.
- **Rationale**: Seed records show per-type differences (for example Age Categories and Sex Groups have no ByName keys).

## R8. Fields per type

- **Decision**: Fields come from the stored attributes (see [data-model.md](./data-model.md)): booleans as check boxes, text as text boxes, display order as a whole number, species as a selection. Production columns `id` and `test_filter` are not stored and are not shown. Organic Environment's avian attribute is stored as `forAvianSpecies`, and Sex Groups' as `excludeAvian`; labels follow the stored names.
- **Rationale**: Spec requirement that pages reflect the data tables.

## R9. Unsaved edits while paging

- **Decision (confirmed by the user)**: Next and Previous are plain links. Moving pages never saves. If the current page has unsaved edits, a warning asks the administrator to confirm before the edits are discarded; "Save changes" is the only way to save. A small progressive-enhancement script marks the form dirty on any input change and shows the warning (a `beforeunload` prompt, plus a confirm on the pagination links). Search and page number are preserved in the address.
- **Rationale**: Matches the production behaviour (links, explicit Save) and the user's choice; no implicit writes.
- **Alternatives**: implicit save on paging (rejected by the user); keeping unsaved edits in the session across pages (heavier, ambiguous Cancel semantics).
- **Limitation**: without JavaScript there is no warning, so unsaved edits on the page are lost on paging. Accepted for an internal admin tool; the script is the only client-side code in this feature and must be keyboard and screen-reader friendly.

## R10. Audit (FR-016)

- **Decision**: Add `updatedAt` and `updatedBy` attributes on written records, and write a structured audit log event for every create, update and delete (including deletes, which leave no record). `updatedBy` is `unauthenticated` until sign-in exists.
- **Rationale**: Uses the existing logging pipeline; no new table or infrastructure.
- **Alternatives**: a dedicated audit table (new infrastructure and local table setup); log-only (loses per-record last-change info).

## R11. Delete protection

- **Decision**: Deleting a species checks for breeds and purposes with that species code and refuses with a list of counts. No other type has dependants. Existing submissions keep stored values, so they are unaffected.
- **Rationale**: FR-010. Species Housings are not species-linked (seed data has no species code).

## R12. Making changes visible without redeploying

- **Decision**: No change needed on the reader side. Existing backend readers query the table per request and have no cache.
- **Rationale**: Satisfies FR-013 and SC-005 by construction; an integration test will prove it.

## R13. Local setup and tooling

- **Decision**: No new service, port, Dockerfile or pipeline job. The existing UI (port 3000) serves `/crud` and the backend (port 3200) serves `/admin/lookups`. The root `dev:ui` and `dev:backend` scripts set `ADMIN_ACCESS_MODE=none`, and the Playwright web servers for the UI and backend do the same. The existing CI jobs already run each service's tests.
