# Feature Specification: Information Message Administration

**Feature Branch**: `005-information-messages`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "we need a facility to update information messages, these information messages are stored in dynamo. for this spec we are only concerned about the creation and updating of a message. we need a form that has a title box and a content box, both should sanitize the user input. there should also be a way of selecting if this message is an 'Information' message or an 'Error' message. this page will be useable by the super-admin only, please put it on the resource /information-messages". Refinement: the production form screenshot is the reference for the page, and the record to maintain is the one in `local/dynamodb/seed/adts-ref-data-info-messages.json`. The page opens the form directly, the message type is held in the record's `type` field, and a "Display custom message on login page" check box drives the record's `isDisabled` field.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Edit the information message (Priority: P1)

A super-admin opens `/information-messages` and sees the form straight away, matching the production screen:

- Heading "Edit information message".
- A "Title" single-line text box, pre-filled with the stored title.
- A "Content" multi-line text box, pre-filled with the stored content.
- The question "What type of message is this?" with two side-by-side radio choices, "Information" and "Error", the stored type pre-selected.
- A "Display custom message on login page" check box, ticked when the message is enabled.
- A green "Save changes" button.
- A "Cancel" link under the button.

They change any of the four values and save. The stored message is updated and they are told it was saved.

**Why this priority**: This is the whole purpose of the feature: letting a super-admin change the message shown to service users without a code release or direct database access.

**Independent Test**: Open `/information-messages` as a super-admin, change the title, content and type, choose "Save changes", reload, and confirm the new values are shown and stored.

**Acceptance Scenarios**:

1. **Given** a stored message, **When** the super-admin opens `/information-messages`, **Then** the form is shown with the stored title and content filled in and the stored type selected.
2. **Given** the form, **When** the super-admin changes the title, content or type and chooses "Save changes", **Then** the stored message is updated and a confirmation is shown.
3. **Given** the form, **When** the super-admin chooses "Save changes" without changing anything, **Then** the stored message is left as it was and they are told there were no changes to save.
4. **Given** the form, **When** the super-admin chooses "Cancel", **Then** no changes are stored and they leave the form.
5. **Given** the form, **When** the super-admin blanks the title or content, or no type is selected, and saves, **Then** the form is redisplayed with an error summary and a message against each failing field, the entered values are kept, and nothing is stored.
6. **Given** the stored message has `isDisabled` false, **When** the form opens, **Then** "Display custom message on login page" is ticked; when `isDisabled` is true the box is unticked.
7. **Given** the check box is changed and saved, **When** the page is reloaded, **Then** the box shows the saved state, and the stored `isDisabled` value is the opposite of the box (ticked stores false, unticked stores true).
8. **Given** the stored message's type is not one of "Information" or "Error", **When** the form opens, **Then** neither radio choice is selected and the super-admin must choose one before saving.

---

### User Story 2 - Create the message when none exists (Priority: P1)

When no information message has been stored yet, `/information-messages` shows the same form with the heading "Add information message", empty Title and Content boxes and no type selected. Saving creates the message. From then on the page behaves as in User Story 1.

**Why this priority**: The request covers creation as well as updating. In a new or reset environment no message exists, and the super-admin needs to be able to add the first one.

**Independent Test**: Start with no stored message, open `/information-messages`, complete the form and save. Then reload and confirm the page shows "Edit information message" with the saved values.

**Acceptance Scenarios**:

1. **Given** no stored message, **When** the super-admin opens `/information-messages`, **Then** the form is shown with the heading "Add information message", empty fields, and the "Display custom message on login page" box ticked by default.
2. **Given** the empty form, **When** the super-admin enters a title and content, selects "Information" or "Error" and saves, **Then** the message is stored and a confirmation is shown.
3. **Given** the empty form, **When** the super-admin saves with a missing title, content or type, **Then** the form is redisplayed with an error against each missing field and nothing is stored.
4. **Given** a message was just created, **When** the super-admin reloads the page, **Then** they see the "Edit information message" form with the saved values, and no second message is created.

---

### User Story 3 - Restrict the page to super-admins (Priority: P1)

Only an authenticated super-admin can see or use `/information-messages`, including viewing the form and saving. Anyone else is refused and no message content is revealed.

**Why this priority**: The message is shown to service users. Allowing anyone other than a super-admin to change it would let public-facing wording, including error messages, be altered without authority.

**Independent Test**: Request the page and submit the form as an anonymous user, as a signed-in user who is not a super-admin, and as a super-admin. Only the super-admin gets access.

**Acceptance Scenarios**:

1. **Given** a user who is not signed in, **When** they request `/information-messages` or submit its form, **Then** access is refused and no message content is shown.
2. **Given** a signed-in user who is not a super-admin, **When** they request the page or submit the form, **Then** access is refused and nothing is stored.
3. **Given** a super-admin, **When** they request the page, **Then** access is granted.
4. **Given** super-admin sign-in does not exist yet, **When** access is tested, **Then** the testable rule is the shared admin access switch (page unavailable unless the relaxed development mode is on); the per-user super-admin check is applied once sign-in supports it.
5. **Given** the access rules used by the lookup administration pages, **When** the relaxed development and test access mode is in effect, **Then** this page follows the same behaviour.

---

### User Story 4 - Safe handling of entered text (Priority: P2)

The Title and Content are cleaned of unsafe input before they are stored. Markup or script entered by the super-admin is never stored in a form that could run when the message is later shown to users. The cleaned text is what is saved and what is shown again on the form.

**Why this priority**: The message is shown to the public, so unsanitised input is a security risk. It sits below the P1 stories only because it governs how they save rather than adding a separate journey.

**Independent Test**: Save a title and content containing script tags, event-handler attributes and other HTML, then reload and confirm no executable markup is stored or shown.

**Acceptance Scenarios**:

1. **Given** a title or content containing script tags or event-handler attributes, **When** the form is saved, **Then** the stored value contains no executable markup.
2. **Given** a title or content of ordinary text with punctuation, **When** the form is saved, **Then** the text is stored unchanged, except that angle brackets (`<` and `>`) are removed.
3. **Given** a title or content that is empty once unsafe markup is removed, **When** the form is saved, **Then** it is treated as empty and rejected with the required-field error.
4. **Given** content with line breaks, **When** it is saved and the page reloaded, **Then** the line breaks are preserved.

---

### Edge Cases

- A title or content longer than the allowed maximum is rejected with an error stating the limit, and the entered text is kept on the form.
- Title or content made up only of whitespace is treated as empty.
- The data store is unavailable: the super-admin sees a clear "could not save, try again" message and the entered values stay on the form.
- The stored message has no `isDisabled` value, or one that is not true/false: the box is shown ticked and the next save stores an explicit value.
- A type other than "Information" or "Error" is submitted: it is rejected as invalid and nothing is stored.
- The stored message carries the record-kind marker `INFORMATION_MESSAGE` in its type field (the current seed data): it is not treated as a chosen type, so the form behaves as in acceptance scenario 8 of User Story 1.
- The stored message has other attributes that the form does not edit (such as its display order and timestamps): they are not lost when the message is saved.
- Two super-admins save at the same time: the last save wins.
- Listing, deleting, reordering or holding several messages is out of scope, and so is any delete action.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a page at `/information-messages` that shows the information message form directly, without an intermediate list.
- **FR-002**: The form MUST match the production screen: heading "Edit information message" (or "Add information message" when none exists), a "Title" text box, a "Content" multi-line text box, the question "What type of message is this?" with side-by-side radio choices "Information" and "Error", a "Display custom message on login page" check box, a green "Save changes" button and a "Cancel" link.
- **FR-003**: The system MUST maintain the single information message held in the reference data information message record (the record shown in `adts-ref-data-info-messages.json`), pre-filling the form from its stored `title` (Title), `description` (Content) and `type` (message type) values.
- **FR-004**: The system MUST create the message, with the same fixed identity as the existing record, when none exists, and MUST NOT create a second message once one exists.
- **FR-005**: The system MUST hold the chosen message type in the record's `type` field as "Information" or "Error", replacing the record-kind marker value `INFORMATION_MESSAGE`.
- **FR-005a**: The system MUST populate the "Display custom message on login page" check box from the record's `isDisabled` value, inverted: ticked when `isDisabled` is false, unticked when true.
- **FR-005b**: On save, the system MUST store `isDisabled` as a true/false value that is the opposite of the check box, and MUST count a change to the box as a change to the message.
- **FR-006**: The system MUST treat the legacy `INFORMATION_MESSAGE` type value as "no type chosen", leave both radio choices unselected, and require a choice before saving.
- **FR-007**: The system MUST require a title, content and a type on every save, and MUST show an error summary plus a message against each missing or invalid field, without storing the change.
- **FR-008**: The system MUST sanitise the Title and Content on every save so that no executable markup is stored, and MUST apply the required-field check after sanitising.
- **FR-009**: The system MUST preserve line breaks in the Content.
- **FR-010**: The system MUST enforce a maximum length on the Title and on the Content and MUST state the limit when it is exceeded.
- **FR-011**: The system MUST update the stored message when changes are saved, MUST record the update time, and MUST tell the super-admin when a save contains no changes.
- **FR-012**: The system MUST preserve every stored attribute of the message that the form does not edit when it saves.
- **FR-013**: The system MUST show a confirmation after a successful create or update, and MUST keep the entered values on the form when a save fails.
- **FR-014**: "Cancel" MUST discard any unsaved changes and leave the form without storing anything.
- **FR-015**: The system MUST restrict the page and its save action to an authenticated super-admin, applying the same access rules as the lookup administration pages, and MUST show no message content to anyone refused.
- **FR-016**: The system MUST NOT provide a delete action.
- **FR-017**: The page MUST be built with the GOV.UK Design System (govuk-frontend) components and patterns already used by the other admin pages (feature 004): the standard layout, text input, text area, radios, check box, button, error summary, notification banner and link components, with no custom replacements where a GOV.UK component exists. It MUST follow the same design principles as the other specs: GOV.UK content and error-message style, inline validation with an error summary, and the existing service look and feel.
- **FR-018**: The page MUST meet the same accessibility standard as the other admin pages (WCAG AA), including labelled fields, a grouped radio choice with a legend, and an error summary that links to the failing field.
- **FR-019**: All page content MUST be contained by landmarks, so that the automated accessibility rule "All page content should be contained by landmarks" passes. This includes the Cancel link, any back link, the confirmation banner and the error summary, in every state of the page (edit, add, validation error, load failure).

### Key Entities

- **Information Message**: A piece of text shown to service users, held in the reference data. Attributes edited here: title, content, type (Information or Error) and whether the message is displayed on the login page (held as `isDisabled`, inverted). Attributes preserved but not edited here: display order and created and updated timestamps. There is one such message, with a fixed identity.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A super-admin can change the title, content or type of the message and save it in under 1 minute from opening `/information-messages`.
- **SC-002**: The form matches the production screen in heading, field labels, field order, radio wording and layout, button and link wording, as confirmed by a side-by-side review.
- **SC-003**: 100% of attempts to view or change the message are refused when the admin access switch is off, and (once super-admin sign-in exists) when the user is anonymous or not a super-admin.
- **SC-004**: 100% of saved titles and content are free of executable markup when read back, across a test set of common script-injection patterns.
- **SC-005**: 100% of saves with a missing title, content or type are rejected with an error identifying the failing field, and nothing is stored.
- **SC-006**: A change saved by a super-admin is shown on the form on the next page load.
- **SC-007**: The page passes the project's automated accessibility checks with no violations, including the landmark rule ("All page content should be contained by landmarks") on the whole document in every page state.

## Assumptions

- "Super-admin" and its access rules are the same as for the lookup administration pages (feature 004), including the relaxed access during development and testing. No new roles are introduced.
- The service holds exactly one information message, as in the current seed data. A list or several messages would be a separate feature.
- Messages are plain text: the sanitiser removes markup rather than allowing a subset of formatting.
- Title and Content maximum lengths are sensible defaults (for example 150 and 1000 characters), to be confirmed during planning.
- The type is held in the record's `type` field as requested. This replaces the record-kind marker `INFORMATION_MESSAGE` that the field holds today, so planning must confirm nothing else reads that value. The record is still identified by its partition and sort key.
- The stored values are "Information" and "Error", matching the radio labels.
- Angle brackets are not allowed in the title or content and are removed on save.
- The check box is the inverse of `isDisabled`: ticking "Display custom message on login page" means the message is not disabled. This is an assumption to confirm.
- The seed file's `isDisabled` entry uses the DynamoDB binary type marker (`"B": false`), which is not valid for a true/false value; planning must correct the seed to a boolean.
- Which parts of the service display the message, and how they use its type, is outside this feature.
- The "Cancel" link reloads `/information-messages`, discarding unsaved changes, because this page is the only one in the feature.
