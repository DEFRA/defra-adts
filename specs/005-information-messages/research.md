# Research: Information Message Administration

## R1. Where the feature lives and how it is gated

- **Decision**: UI route in `adts-ui`, endpoint in `adts-backend`, both registered only when the existing admin access setting is enabled (`ADMIN_ACCESS_MODE=none` and not production). The UI's sign-in bypass (`isAdminPath` in `src/auth.js`) is extended to `/information-messages`.
- **Rationale**: Feature 004 established this switch as the single place where super-admin sign-in will be plugged in later. Reusing it keeps one access decision for all admin pages and satisfies spec FR-015 ("same access rules as the lookup pages").
- **Alternatives considered**: A separate switch (rejected: two places to change when sign-in arrives); no gating (rejected: unauthenticated public editing).

## R2. Record identity and "create when none exists"

- **Decision**: The message is the fixed item `PK=REF#INFORMATION_MESSAGE`, `SK=ID#1`. Create uses a conditional put (`attribute_not_exists(PK)`); update uses an update expression on the same key.
- **Rationale**: Guarantees a second message can never be created (FR-004), even with two concurrent first saves, and an update never wipes unedited attributes (FR-012).
- **Alternatives considered**: Query the partition and pick the first item (rejected: allows drift if another item is ever added); overwrite with a full put (rejected: loses attributes such as `index`).

## R3. Field mapping

| Form field | Stored attribute | Notes |
|------------|------------------|-------|
| Title | `title` | sanitised, required, max 150 |
| Content | `description` | sanitised, required, max 1000, line breaks kept |
| Type | `type` | `Information` or `Error` (replaces the marker `INFORMATION_MESSAGE`) |
| Display custom message on login page | `isDisabled` | boolean, stored as the inverse of the box |

- **Decision**: Store `type` as `Information` / `Error`, matching the radio labels. Treat any other stored value, including the legacy `INFORMATION_MESSAGE`, as "no type chosen".
- **Rationale**: Searching `services/` and `local/` found nothing that reads `type = INFORMATION_MESSAGE`; the record is found by its partition and sort key. Changing the field is therefore safe for current code. Any future reader must treat the field as the message type.
- **Alternatives considered**: A separate `messageType` attribute (rejected by the product owner, who asked for the `type` field).

## R4. Sanitising

- **Decision**: Server-side, in the backend, to plain text: normalise line endings to `\n`, remove control characters (keeping newlines), remove HTML tags repeatedly until stable, then remove any remaining `<` and `>`, trim, and apply the required and length checks to the cleaned value. Nunjucks autoescape stays on when the text is rendered.
- **Rationale**: The spec requires no executable markup to be stored and permits plain text only. With every angle bracket removed, no tag, script element or event-handler attribute can be formed, and the output is escaped as a second layer. The check order (sanitise, then validate) satisfies the "empty after cleaning" rule.
- **Alternatives considered**: A sanitising library with an allow-list (rejected: new dependency for a formatting feature nobody asked for); escaping only on output (rejected: spec requires cleaned values to be stored); regex-only tag stripping without removing brackets (rejected: nested-tag bypasses such as `<<script>script>`).
- **Trade-off**: Legitimate text containing `<` or `>` (for example "temperature > 40") loses those characters. Accepted for the safety guarantee; can be revisited if admins need them.

## R5. Length limits

- **Decision**: Title 150 characters, Content 1000 characters, counted after sanitising.
- **Rationale**: Sensible for a banner-style message; both are constants in one validation module so they are easy to tune.

## R6. isDisabled semantics and seed correction

- **Decision**: Check box ticked means `isDisabled = false`. Missing or non-boolean stored value is shown as ticked and written explicitly on the next save. The seed file's `"isDisabled": { "B": false }` is changed to `{ "BOOL": false }`.
- **Rationale**: In DynamoDB `B` is the binary type; a literal `false` is not valid there and would break seeding or read back as the wrong type.
- **Alternatives considered**: Box sets `isDisabled` directly (rejected: label reads "display", which is the opposite of "disabled"; flagged in the spec as an assumption to confirm).

## R7. Concurrency and failure handling

- **Decision**: Last write wins on update; create is protected by the conditional put. If a create loses the race, the backend returns a conflict and the UI reloads the form in edit mode with the stored values and a notice. Data-store failure returns 503 and the UI keeps the entered values.
- **Rationale**: Matches the spec edge cases and keeps the form simple.

## R8. Cancel destination

- **Decision**: "Cancel" is a link to `/information-messages` (GET), which reloads the form from stored values and discards edits.
- **Rationale**: The form is the only page in this feature; there is no list to return to. Confirmed assumption from the spec.

## R9. Page features

- **Decision**: POST-redirect-GET with a flash-style confirmation ("Information message saved", "Information message created", "No changes to save"), reusing the pattern used by 004. Radios use the inline GOV.UK variant; checkbox uses the standard single-checkbox component.
