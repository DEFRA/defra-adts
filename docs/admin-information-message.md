# Information message administration

Super-admin page for creating or editing the single information message held in DynamoDB (`adts-reference-data`, `PK=REF#INFORMATION_MESSAGE`, `SK=ID#1`).

- Page: `adts-ui` at `/information-message` (add form when no message exists, edit form otherwise)
- API: `adts-backend` at `GET` and `PUT /admin/information-message` (called only by `adts-ui`)
- Access: the same `ADMIN_ACCESS_MODE` rule as the lookup pages (see [admin-lookups.md](./admin-lookups.md)); the routes do not exist when admin access is off, and in production
- Home page: signed-in users see the message under "Signed in as …" when "Display message on home page" is ticked. `Error` messages have a red border and `Information` messages a blue one. The UI reads it from `GET /information-message` on `adts-backend`, which returns `204` when no message is enabled. If the lookup fails, the home page renders without the message.
- Design: `specs/005-information-messages/`

## Field mapping

| Form field | Stored attribute | Rules |
|------------|------------------|-------|
| Title | `title` | Required, 150 characters or fewer, sanitised |
| Content | `description` | Required, 1000 characters or fewer, sanitised, line breaks kept |
| What type of message is this? | `type` | `Information` or `Error`. The legacy value `INFORMATION_MESSAGE` shows as nothing selected and a choice is required |
| Display message on home page | `isDisabled` | Inverted: ticked stores `isDisabled: false`. A missing value shows as ticked |

Updates change only `title`, `description`, `type`, `isDisabled` and `updated_at`. Creating writes `index` 1 and `created_at` as well, using a conditional put so a second message cannot be created.

## Sanitising

Title and content are cleaned in the backend before validation: line endings normalised to `\n`, control characters removed, HTML tags removed repeatedly until none remain, any remaining `<` or `>` removed, then trimmed. Text such as "temperature > 40" therefore loses the `>`. The page always escapes the value when it is displayed.

## Audit

Each create or update logs `admin.informationMessage.audit` with the changed attribute names and user, never the message text.
