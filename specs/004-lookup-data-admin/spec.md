# Feature Specification: Lookup Data Administration

**Feature Branch**: `004-lookup-data-admin`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "We need pages that will allow the editing of the following look up items stored in Dynamo: Age Categories, Clinical Signs, Counties, Organic Environment, Sex Groups, Species, Species Animal Breeds, Species Animal Purposes, Species Housing. Each of these should be on its own page, the user should have complete CRUD operations for each item. These pages should all be behind a menu page listing these data types."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose a lookup list from a menu (Priority: P1)

An administrator opens the "Lookups Management" menu page, available at the address `crud/`. It reproduces the menu currently in production: a heading followed by a table with the columns "Lookup Table" and "Lookup Table Code", one row per lookup type, and an "Edit" link at the end of each row. Selecting "Edit" opens the page for that type. Each lookup page offers a way back to the menu.

The menu content is:

| Lookup Table | Lookup Table Code |
|--------------|-------------------|
| Age Categories | age_categories |
| Clinical Signs | clinical_signs |
| Counties | counties |
| Organic Environment | organic_environment |
| Sex Groups | sex_groups |
| Species | species |
| Species Animal Breeds | species_animal_breeds |
| Species Animal Purposes | species_animal_purposes |
| Species Housings | species_housings |

**Why this priority**: The menu is the entry point to every other page, so no editing is possible without it. Matching the production menu keeps administrators' existing habits and training valid.

**Independent Test**: Open `crud/`, compare it with the production menu (heading, column titles, row order, labels, codes and Edit links), select each Edit link in turn and confirm the matching page opens and can return to the menu.

**Acceptance Scenarios**:

1. **Given** an authorised administrator, **When** they open `crud/`, **Then** they see the heading "Lookups Management" and a table with the column headings "Lookup Table" and "Lookup Table Code", listing exactly the nine rows shown above in that order.
2. **Given** the menu is displayed, **When** the administrator selects the "Edit" link on a row, **Then** the page for that lookup type opens.
3. **Given** a lookup page is open, **When** the administrator chooses to go back, **Then** they return to the menu.
4. **Given** the menu is displayed, **When** it is compared with the production menu, **Then** the wording, row order, columns and link text are identical, and the layout uses the same visual style (plain table with row dividers, bold column headings, underlined Edit links, the Edit column right-aligned).
5. **Given** the final release where super-admin sign-in is in place, **When** a user who is not an authenticated super-admin opens `crud/`, **Then** access is refused and the menu is not shown. During development and testing, before that sign-in exists, the pages are open without authentication.

---

### User Story 2 - View and find lookup items (Priority: P1)

Each lookup type has an edit page at `crud/N/edit`, where N is the position of the type in the menu (for example `crud/6/edit` is Species, the sixth type). The page is titled "Edit <Type> Lookup Table" (for example "Edit Species Lookup Table"). It shows a green "Add new items" button, followed by a table with one row per existing item. Each row shows the item's identifying number, its editable fields in the same row, and a red "Delete" button. For long lists (such as breeds or counties) the administrator can also search or filter to find an item.

The fields shown must reflect the data held for that type in the service's data store, not a fixed copy of the production screen. For Species, the production screen shows id, description, lims_code, most_common, is_avian, is_mammal, is_ruminant, test_filter and index. The stored Species data holds a code, description, most-common, avian, mammal and ruminant indicators and a display order; there is no test filter and no separate numeric id. The Species page therefore shows the fields that are actually held.

Each field uses an input suited to its data:

- Yes/no settings (for example most common, avian, mammal, ruminant) are check boxes, not free text, and show as ticked or unticked.
- Text values (description, code) are text boxes.
- Display order is a numeric box that accepts whole numbers only.
- A species link on species-scoped types (breeds, purposes) is a selection from the existing species.

**Why this priority**: Administrators must see current values before they can change them, and the larger lists are unusable without a way to find items.

**Independent Test**: Open each page and confirm the existing items are shown in order, that long lists are split across pages with working Next and Previous links, and that search narrows long lists.

**Acceptance Scenarios**:

1. **Given** a lookup type with existing items, **When** the administrator opens its page at `crud/N/edit`, **Then** the title reads "Edit <Type> Lookup Table", a green "Add new items" button is shown above the table, and all items are listed in their configured order, each with a red "Delete" button.
2. **Given** the Species page, **When** it is displayed, **Then** the most common, avian, mammal and ruminant settings appear as check boxes reflecting stored values, the description and code as text boxes and the display order as a numeric box, and no field that is not held for Species (such as a test filter) is shown.
3. **Given** any lookup page, **When** it is displayed, **Then** no yes/no setting is presented as free text, and every column shown corresponds to data held for that type.
4. **Given** a lookup type with more than 50 items, **When** the administrator opens its page, **Then** only the first 50 items are shown, and below the table a "Next" link with the text "2 of 5" (current page of total pages) is shown at the right-hand side, above the "Save changes" button and "Cancel" link.
5. **Given** a page other than the first, **When** it is displayed, **Then** a "Previous" link to the preceding page is shown, with the page position (for example "1 of 5"), and the last page shows no "Next" link.
6. **Given** a lookup type with 50 items or fewer, **When** its page is displayed, **Then** no pagination links are shown.
7. **Given** a paginated list, **When** the administrator moves to another page, **Then** items continue in display order with no item repeated or skipped, and the item numbers continue from the previous page (for example the second page starts at 51).
8. **Given** a long list, **When** the administrator enters search text, **Then** only items whose code or description contains the text are shown, with pagination applied to the matching items.
9. **Given** a lookup type with no items, **When** the page is opened, **Then** an empty-state message and the option to add an item are shown.

---

### User Story 3 - Add a new lookup item (Priority: P1)

The administrator selects the green "Add new items" button on a lookup page, which opens that type's create page at `crud/N/create` (for example `crud/6/create` for Species). The button is labelled "Add new items" because the production label "Add new fields" is misleading: the button adds items, not fields.

The create page is titled "Create <Type> Lookup Table Values" (for example "Create Species Lookup Table Values"). It shows a table with the same columns as the edit page and ten blank rows, so up to ten items can be added in one go. The identifier column shows "n/a" on every row because an identifier does not exist until the item is saved. Below the table are a green "Save changes" button and a "Cancel" link that returns to the lookup page without saving. Rows left completely blank are ignored. As on the edit page, the columns shown are those held for the type (the production Species screen's id and test_filter columns are not carried over), and yes/no settings are check boxes rather than free text. The enter-value cells in the production screenshot are all empty text boxes; in the new pages the inputs are suited to the data as described for the edit page.

**Why this priority**: Adding values such as a new species or county is the most common reason to maintain lookup data.

**Independent Test**: Add an item on any page and confirm it appears in the list and is offered wherever that lookup is used in the service.

**Acceptance Scenarios**:

1. **Given** a lookup page, **When** the administrator selects the button, **Then** it is labelled "Add new items" and opens `crud/N/create` for that type.
2. **Given** the create page, **When** it is displayed, **Then** it is titled "Create <Type> Lookup Table Values", shows ten blank rows with "n/a" as the identifier, a green "Save changes" button and a "Cancel" link.
3. **Given** the create page with one or more rows filled in, **When** the administrator selects "Save changes", **Then** each completed row becomes a new item, blank rows are ignored, and the lookup page lists the new items with a confirmation.
4. **Given** the create page, **When** the administrator selects "Cancel", **Then** nothing is saved and they return to the lookup page.
5. **Given** the add form for a type, **When** the administrator enters valid details and saves, **Then** the item appears in the list and a confirmation is shown.
6. **Given** the add form, **When** a required field is empty or the code already exists for that type (including duplicates between rows on the same form), **Then** nothing on the form is saved, the entered values are kept, and a clear error message identifies the problem row and field.
7. **Given** the add form for a type with yes/no settings, **When** it is displayed, **Then** those settings are check boxes, not free text.
8. **Given** a type scoped to a species (breeds, purposes), **When** adding an item, **Then** the administrator must choose which species it belongs to from the existing species.

---

### User Story 4 - Edit an existing lookup item (Priority: P2)

The administrator changes an existing item's description, display order or type-specific settings.

**Why this priority**: Corrections and wording changes are frequent but less urgent than being able to add values.

**Independent Test**: Edit an item, save, and confirm the list and the rest of the service show the updated values.

**Acceptance Scenarios**:

1. **Given** an existing item, **When** the administrator changes its description and saves, **Then** the list shows the new description and a confirmation is shown.
2. **Given** an edit form with invalid input, **When** the administrator saves, **Then** the change is rejected with a clear error and the original values remain.
3. **Given** an item's code is referenced by existing records, **When** the administrator edits it, **Then** the code itself cannot be changed.

---

### User Story 5 - Delete a lookup item (Priority: P2)

The administrator removes an item that is no longer needed, after confirming the action.

**Why this priority**: Completes the full CRUD set; removing obsolete values is less frequent than adding or editing.

**Independent Test**: Delete an item, confirm the prompt, and verify it no longer appears in the list or in the rest of the service.

**Acceptance Scenarios**:

1. **Given** an existing item, **When** the administrator chooses delete, **Then** they are asked to confirm and the item name is shown.
2. **Given** the confirmation prompt, **When** they confirm, **Then** the item is removed and a confirmation is shown.
3. **Given** the confirmation prompt, **When** they cancel, **Then** the item is unchanged.
4. **Given** a species that still has breeds or purposes depending on it, **When** the administrator tries to delete it, **Then** deletion is blocked and the dependent items are explained.

---

### Edge Cases

- Two administrators edit or delete the same item at the same time: the later save is rejected with a message that the item has changed, rather than silently overwriting.
- An item is deleted by another administrator while the edit form is open: the save fails with a clear "item no longer exists" message.
- Code or description contains leading/trailing spaces, mixed case or special characters: input is trimmed, and duplicate codes are detected regardless of case.
- Very long descriptions or codes exceed the allowed length: rejected with a clear message.
- The data store is unavailable: a friendly error is shown and no partial change is made.
- A type with thousands of items (for example breeds): the page remains usable through pagination and search.
- The administrator has made unsaved edits on one page and selects "Next" or "Previous": the administrator is warned before the unsaved edits are discarded and can choose to stay on the page; moving between pages never saves changes.
- Items are added or deleted while the administrator is moving between pages: pages are recalculated, and the page number is corrected if it no longer exists.
- A user who is not a super-admin navigates directly to a lookup page once super-admin sign-in is in place: access is refused. (Not applicable while the pages are unauthenticated in development and testing.)
- Display order values collide or leave gaps: the order remains stable and predictable.
- Species Housings are not linked to a species, so deleting a species never affects them.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a "Lookups Management" menu page at the address `crud/`, matching the production menu exactly: a table with columns "Lookup Table" and "Lookup Table Code", nine rows in the order Age Categories (`age_categories`), Clinical Signs (`clinical_signs`), Counties (`counties`), Organic Environment (`organic_environment`), Sex Groups (`sex_groups`), Species (`species`), Species Animal Breeds (`species_animal_breeds`), Species Animal Purposes (`species_animal_purposes`) and Species Housings (`species_housings`), each with an "Edit" link.
- **FR-002**: The system MUST provide a separate page for each lookup type, opened from the menu's "Edit" link and identified by its lookup table code, with a link back to the menu.
- **FR-002a**: The menu MUST show the lookup table code exactly as listed above, and the "Edit" link text MUST be accessible to screen readers by including the lookup name (for example, "Edit Age Categories").
- **FR-003**: Each lookup page MUST be available at `crud/N/edit` (N being the type's position in the menu), titled "Edit <Type> Lookup Table", and MUST list all items of that type in their configured display order, showing the fields actually held for that type, each row with a red "Delete" button.
- **FR-003a**: Each lookup page MUST show a green button labelled "Add new items" that opens the type's create page at `crud/N/create`.
- **FR-003d**: Each create page MUST be titled "Create <Type> Lookup Table Values", show ten blank rows with "n/a" as the identifier, a green "Save changes" button and a "Cancel" link, MUST ignore fully blank rows, and MUST save all completed rows together or none of them if any row is invalid.
- **FR-003b**: Fields MUST use inputs suited to their data: check boxes for yes/no settings, text boxes for text, whole-number inputs for display order, and a selection of existing species for species links. Yes/no settings MUST NOT be free text.
- **FR-003c**: The fields shown on each page MUST be derived from the data held for that type, so the Species page shows code, description, most common, avian, mammal, ruminant and display order, and does not show a test filter or separate numeric id.
- **FR-004**: Each page MUST let the administrator search or filter items by code or description.
- **FR-004a**: Each edit page MUST paginate its items, showing 50 per page in display order, with "Previous" and "Next" links that show the current position (for example "2 of 5"), placed below the table and above the "Save changes" button and "Cancel" link, and no pagination when there is only one page. Pagination MUST apply to search results and MUST NOT repeat or skip items between pages.
- **FR-004b**: Moving between pages MUST NOT save changes; when the current page has unsaved edits the administrator MUST be warned and given the choice to stay before the edits are discarded.
- **FR-005**: Administrators MUST be able to create new items on each page, providing a unique code, a description (a name for Counties) and any type-specific settings.
- **FR-006**: Administrators MUST be able to edit an existing item's description, display order and type-specific settings; the code MUST NOT be editable once created.
- **FR-007**: Administrators MUST be able to delete an item after an explicit confirmation step.
- **FR-008**: The system MUST validate all input (required fields, maximum lengths, allowed values, code uniqueness within the type, or within the species for species-scoped types) and show clear, field-level error messages.
- **FR-009**: The system MUST require species-scoped items (Species Animal Breeds, Species Animal Purposes) to be linked to an existing species. Species Housings are a single shared list and are not linked to a species.
- **FR-010**: The system MUST prevent deletion of a species that still has dependent breeds or purposes, and MUST explain why.
- **FR-011**: The system MUST preserve type-specific settings: avian/non-avian indicators on Age Categories, Clinical Signs, Species Animal Purposes and Species Housing; avian exclusion on Sex Groups; and avian, mammal, ruminant and most-common indicators on Species.
- **FR-012**: The system MUST detect conflicting concurrent changes and reject the later one with an explanatory message rather than overwriting.
- **FR-013**: Changes MUST take effect for the rest of the service without requiring a redeployment, so that new and edited values appear in the submission journeys that use them.
- **FR-014**: The system MUST show a confirmation message after each successful create, update or delete, and a clear error message if the operation fails.
- **FR-015**: The menu and all lookup pages are for super-admin users only. Super-admins will sign in through a separate identity provider, to be implemented later. Until then, during development and testing, the pages MAY be accessed without authentication. The design MUST allow that sign-in to be added later, restricting every page, and every create, update and delete action, to authenticated super-admins without reworking the pages.
- **FR-016**: The system MUST record who made each create, update and delete, and when, so changes can be audited.
- **FR-017**: All pages MUST follow the service's existing visual design and meet the accessibility standard applied across the service, including keyboard operation and screen-reader-friendly error messages.

### Key Entities

- **Lookup Type**: One of the nine managed lists; defines which settings its items carry and whether items are scoped to a species.
- **Age Category**: Code, description, avian indicator, display order.
- **Clinical Sign**: Code, description, avian indicator, display order.
- **County**: Code, name, display order.
- **Organic Environment**: Code, description, display order.
- **Sex Group**: Code, description, avian-exclusion indicator, display order.
- **Species**: Code, description, avian, mammal, ruminant and most-common indicators, display order.
- **Species Animal Breed**: Code, description, parent species, display order.
- **Species Animal Purpose**: Code, description, parent species, avian indicator, display order.
- **Species Housing**: Code, description, avian indicator, display order.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An administrator can reach any of the nine lookup pages from the menu in one action (selecting "Edit"), and the menu matches the production menu in 100% of its visible text, row order and links.
- **SC-002**: An administrator can add a new item to any lookup list in under one minute.
- **SC-003**: Any lookup list, including the largest, shows its first page of results or search results within 2 seconds for 95% of requests.
- **SC-004**: Once super-admin sign-in is in place, 100% of attempts by anyone other than an authenticated super-admin to open the menu or any lookup page are refused.
- **SC-005**: 100% of created, edited and deleted items are reflected in the submission journeys that use them without redeployment.
- **SC-006**: At least 90% of administrators complete an add, edit and delete on their first attempt without help.
- **SC-007**: No change made by one administrator is silently overwritten by another; 100% of conflicts are surfaced.
- **SC-008**: Every change is recorded with its time and, once super-admin sign-in is in place, the super-admin who made it, in 100% of cases.

## Assumptions

- The nine lookup types are those shown on the production "Lookups Management" menu; "Organic" is covered by "Organic Environment", the only organic list currently held.
- The production menu is the visual and content reference for the new menu; where the menu says "Species Housings" the plural is deliberately kept, even though other parts of this specification say "Species Housing".
- The production Species edit page is the layout reference for lookup pages; the production fields not held for a type (for example the Species test filter and numeric id) are intentionally not carried over.
- The production Species create page (ten blank rows, "n/a" identifiers, "Save changes" button and "Cancel" link) is the layout reference for create pages; ten rows is the number shown per visit.
- The position N in `crud/N/edit` and `crud/N/create` follows the menu order (1 Age Categories to 9 Species Housings).
- Edits made on a lookup page are saved with the "Save changes" button below the table and pagination, and the "Cancel" link discards them, as shown on the production edit page.
- The production edit page shows 50 items per page (item numbers 48 to 50 end the first page of "2 of 5" for Species); this page size is kept for all lookup types.
- These pages are used only by super-admin users, who will authenticate through a separate identity provider that is out of scope here and will be implemented later. Until then, during development and testing, the pages are unauthenticated. The audit requirement (FR-016) will record the signed-in super-admin once sign-in exists, and an "unauthenticated" marker until then.
- Items are identified by a code that is fixed after creation; descriptions, ordering and settings are editable.
- Deleting an item is permanent; there is no restore or archive function in this release.
- Deleting items that are already referenced by existing submissions does not alter those submissions; submissions keep the values they were created with.
- Bulk import and export of lookup data are out of scope.
- Pages are for desktop and tablet use by internal staff; mobile optimisation is not required.
- The changes edit the same lookup data the rest of the service already reads, so no data migration is needed.
