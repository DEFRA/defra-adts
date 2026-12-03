# Contract: Admin Pages (adts-ui)

Server-rendered pages. N is the type number from [data-model.md](../data-model.md) (1 to 9). An unknown N returns 404.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/crud/` | "Lookups Management" menu: heading, table with "Lookup Table" and "Lookup Table Code" columns, nine rows, an "Edit" link per row (accessible name "Edit <label>") |
| GET | `/crud/{N}/edit?page=&search=` | "Edit <Label> Lookup Table": green "Add new items" button, search box, in-row editable table (50 per page), red Delete buttons, Previous/Next with "x of y", "Save changes" button, "Cancel" link |
| POST | `/crud/{N}/edit` | Save the current page's rows. Success: redirect to the same edit page (same page and search) with a confirmation. Previous/Next are plain GET links and never save; a dirty-form warning is shown before leaving. Validation or conflict error: re-render with error summary and the submitted values retained |
| GET | `/crud/{N}/create` | "Create <Label> Lookup Table Values": 10 blank rows, "n/a" id, "Save changes" button, "Cancel" link |
| POST | `/crud/{N}/create` | Create all completed rows or none. Blank rows ignored. Success: redirect to the edit page with a confirmation. Error: re-render with row-and-field errors and values retained |
| GET | `/crud/{N}/delete?code=&species=` | Confirmation page naming the item, with "Delete" and "Cancel" |
| POST | `/crud/{N}/delete` | Perform the delete (carries code, species and loaded version). Success: redirect to the edit page with a confirmation. Refused (species has dependants) or conflict: re-render with explanation |
| GET | `/health` | Liveness for the platform |

Cancel links return to the edit page (or the menu from the edit page) without saving.

## Form conventions

- Checkbox fields post a value only when ticked; absent means false.
- Each row posts its code (and species code for breeds and purposes) and the loaded `version` as hidden fields; the code is shown read-only on the edit page.
- Row inputs have labels that include the row's description, for assistive technology.

## Responses

| Status | When |
|--------|------|
| 200 | Page rendered (including re-render with errors) |
| 302/303 | After a successful change |
| 404 | Unknown lookup type or item |
| 409 shown as a page message | Conflicting change |
| 502/503 as an error page | Backend unavailable; no partial change |
