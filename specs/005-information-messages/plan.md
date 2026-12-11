# Implementation Plan: Information Message Administration

**Branch**: `005-information-messages` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-information-messages/spec.md`

## Summary

Give super-admins a single form at `/information-messages` to create or edit the one information message held in the DynamoDB reference-data table: title, content, type (Information or Error) and a "Display custom message on login page" check box that drives `isDisabled` (inverted). Title and content are sanitised to plain text before storage.

Approach: no new services or packages. The page is added to the existing `adts-ui` service and the data operations to the existing `adts-backend` service, following the pattern set by feature 004 (lookup administration): the same `ADMIN_ACCESS_MODE` switch gates the UI route and a new backend endpoint, the UI never touches DynamoDB, and the backend validates, sanitises, writes and logs an audit event. The record is addressed by its fixed key (`REF#INFORMATION_MESSAGE` / `ID#1`), so a second message can never be created.

## Technical Context

**Language/Version**: Node.js (ES modules), as the existing services

**Primary Dependencies**: Existing only. UI: Hapi, Vision, Nunjucks (autoescape on), govuk-frontend, Joi. Backend: Hapi, Joi, AWS SDK DynamoDB document client. No new packages (see [research.md](./research.md) for the sanitiser decision)

**Storage**: Existing `adts-reference-data` table; one item, PK `REF#INFORMATION_MESSAGE`, SK `ID#1`. No new tables or indexes

**Testing**: Jest (unit, integration, route, accessibility with jest-axe) in UI and backend; Playwright end-to-end against local DynamoDB; 90% coverage minimum for new code

**Target Platform**: Existing Linux containers on the DEFRA cloud platform

**Project Type**: Web application (server-rendered UI plus backend API)

**Performance Goals**: Page load and save each under 2 seconds for 95% of requests (single-item read/write)

**Constraints**: Same access rules as feature 004 (no sign-in in dev/test, routes not registered in production until super-admin sign-in exists); sanitised plain text only; stored attributes not edited by the form must be preserved; additive change to the stored record

**Scale/Scope**: One record, a handful of super-admins, one page

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Assessment |
|-----------|------------|
| GOV.UK Design System by default | Pass. Uses govuk-frontend text input, textarea, radios (inline), checkbox, button, error summary and link components. |
| Accessible and inclusive | Pass with work: labelled fields, radio group with legend, error summary linking to fields, jest-axe over the whole document (including landmarks, as learned in 004), manual keyboard/screen-reader check. |
| Privacy and security by design | Conditional pass, as 004. Super-admin sign-in is not yet available, so the page and endpoint are only registered when `ADMIN_ACCESS_MODE=none` outside production. Input is sanitised server-side and also auto-escaped on output. No personal data. Residual risk (unauthenticated in dev/test) already recorded for 004. |
| Quality, reliability, operability | Pass. Audit log event on every create/update (no message text logged beyond field names); data-store failures reported to the user and logged. |
| Testing (unit, integration, e2e; 90% coverage) | Pass. Plan covers all three levels. |
| Service architecture | Pass. No new deployables; UI talks to backend over a documented interface ([contracts/](./contracts/)); only the backend accesses DynamoDB. |

**Post-design re-check**: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/005-information-messages/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── backend-admin-api.md
│   └── admin-page.md
└── tasks.md              # created later by /speckit-tasks
```

### Source Code (repository root)

```text
services/adts-backend/src/
├── app.js                                  # register the route inside the existing adminAccess.enabled block
├── routes/adminInformationMessage.js       # GET/PUT /admin/information-message
├── data/informationMessage/
│   ├── repository.js                       # get, conditional create, update (preserve other attributes)
│   ├── sanitise.js                         # plain-text sanitiser
│   └── validation.js                       # Joi schema, length limits, type values
services/adts-backend/tests/                # unit + route tests mirroring the above

services/adts-ui/src/
├── app.js                                  # register route inside the existing getAdminAccess().enabled block
├── auth.js                                 # include /information-messages in isAdminPath
├── backend/informationMessage.js           # client for the backend endpoint
├── routes/informationMessage.js            # GET + POST /information-messages
└── views/information-message/index.njk     # the form
services/adts-ui/tests/                     # route, accessibility tests

tests/e2e/admin/information-message.spec.js # Playwright journey
local/dynamodb/seed/adts-ref-data-info-messages.json   # correct isDisabled to a boolean
```

**Structure Decision**: Mirror the 004 split (UI route + backend client; backend route + data module). A separate small data module is used rather than extending the lookups repository because the record is a singleton with different key and attribute rules.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|------|------------|--------------------------------------|
| Hand-written plain-text sanitiser instead of a library | Avoids a new dependency for a plain-text-only requirement; removing every angle bracket leaves nothing that can form markup | A tag-stripping library is heavier than needed and an allow-list is not required (no formatting allowed) |
