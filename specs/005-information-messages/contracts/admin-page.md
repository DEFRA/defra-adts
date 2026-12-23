# Contract: Information Message Page (adts-ui)

Server-rendered page. Registered only when admin access is enabled; bypasses the practice-user sign-in in the same way as `/crud`.

## GET /information-message

Reads the message from the backend and renders the form.

| Backend result | Page |
|----------------|------|
| 200 | Heading "Edit information message"; fields pre-filled |
| 404 | Heading "Add information message"; empty fields; "Display message on home page" ticked |
| 503 / failure | Error page content stating the message could not be loaded; no form |

## Form layout (top to bottom)

1. `<h1>` "Edit information message" or "Add information message"
2. Error summary (only after a failed save), each item linking to its field
3. "Title": single-line text input, name `title`
4. "Content": GOV.UK character-count text area, name `content`, maximum 1000 characters; the limit is enforced in the browser and on the backend
5. Radio group, legend "What type of message is this?", inline, name `messageType`, values `Information` and `Error`; none selected when the stored type is not valid
6. Check box "Display message on home page", name `displayOnLoginPage`, value `true`
7. Green "Save changes" button
8. "Cancel" link to `/information-message`

A confirmation banner appears after a successful save: "Information message created", "Information message saved", or "No changes to save".

## POST /information-message

Form body: `title`, `content`, `messageType`, `displayOnLoginPage` (absent when unticked). The UI forwards the values to `PUT /admin/information-message` ([backend contract](./backend-admin-api.md)).

| Backend result | Behaviour |
|----------------|-----------|
| 201 / 200 updated | Redirect to GET with the matching confirmation |
| 200 unchanged | Redirect to GET with "No changes to save" |
| 400 | Re-render with error summary and a message per failing field; entered values retained; HTTP 400 |
| 409 | Redirect to GET (now an edit form) with a notice that the message already exists |
| 503 / failure | Re-render with "We could not save the message. Try again." and the entered values retained |

## Error messages

| Field | Condition | Message |
|-------|-----------|---------|
| title | empty after cleaning | Enter a title |
| title | over 150 | Title must be 150 characters or fewer |
| content | empty after cleaning | Enter the message content |
| content | over 1000 | Content must be 1000 characters or fewer |
| messageType | none or invalid | Select whether this is an Information or Error message |

## Accessibility

Labels bound to inputs; radios in a fieldset with legend; error summary receives focus on render; **all page content inside landmarks** (header, `main`, footer; Cancel link, confirmation banner and any back link inside `main` or a labelled `nav`; nothing in `beforeContent` outside a landmark); verified with jest-axe on the whole document with the `region` rule enabled, in the edit, add, error and load-failure states.

## Design

Built only from govuk-frontend components (input, character count, inline radios, checkbox, button, error summary, notification banner) on the existing layout, matching the feature 004 pages.
