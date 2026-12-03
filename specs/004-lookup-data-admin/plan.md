# Implementation Plan: Lookup Data Administration

**Branch**: `004-lookup-data-admin` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-lookup-data-admin/spec.md`

## Summary

Give super-admin users a "Lookups Management" menu (`crud/`) and, for each of nine reference-data types held in the DynamoDB reference table, paginated edit pages (`crud/N/edit`) and bulk create pages (`crud/N/create`) with full create, read, update and delete.

Approach: no new services. The pages are added to the existing `adts-ui` service (Hapi + Nunjucks + GOV.UK Frontend) under `/crud`, and the data operations are added to the existing `adts-backend` service under `/admin/lookups`. The backend remains the only code that touches DynamoDB: it validates, enforces dependencies and optimistic concurrency, writes the reference records (keeping index keys consistent) and emits audit log events. Both the UI pages and the backend endpoints sit behind a single admin-access switch, so the separate super-admin sign-in can be plugged in later. Field lists and input types are driven by one per-type definition in each service, so pages reflect the stored attributes.

## Technical Context

**Language/Version**: Node.js (ES modules), matching the existing services (container base image on Node 26.x, local dev on Node 24+)

**Primary Dependencies**: Existing only. UI: Hapi, Vision, Inert, Yar, Nunjucks, govuk-frontend, Joi. Backend: Hapi, Boom, Joi, AWS SDK DynamoDB document client. No new packages

**Storage**: Existing DynamoDB reference-data table (`adts-reference-data`, partition `REF#<TYPE>`, sort `ORDER#<nnnn>#<code>`, indexes ByCode, ByName, ByAvian). No new tables

**Testing**: Jest (unit, integration, route, accessibility with jest-axe) in the UI and backend; Playwright end-to-end against local DynamoDB; 90% coverage minimum per the constitution

**Target Platform**: Existing Linux containers on the DEFRA cloud platform (no new deployables)

**Project Type**: Web application (existing server-rendered UI plus backend API)

**Performance Goals**: First page of any list or search under 2 seconds for 95% of requests (SC-003)

**Constraints**: Pages must look and behave like the production pages; no authentication in development/test, and the admin routes must not be exposed in production until super-admin sign-in exists; additive-only changes to stored records so existing readers are unaffected; the existing practice-user sign-in must be unaffected

**Scale/Scope**: 9 lookup types; largest list (breeds) is a few thousand items; a handful of super-admin users; 50 items per page

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Assessment |
|-----------|------------|
| GOV.UK Design System by default | Pass. Pages use govuk-frontend table, button, pagination, error summary and checkbox components. The wide editable table is a justified adaptation, mirroring production (see Complexity Tracking). |
| Accessible and inclusive | Pass with work: labelled inputs per row, descriptive "Edit <name>" link text, error summary, keyboard-operable, jest-axe tests plus manual checks. |
| Privacy and security by design | Conditional pass. Super-admin sign-in is deferred by decision. Mitigation: a single `ADMIN_ACCESS_MODE` setting; the admin routes are only registered in non-production environments with mode `none`, and in production they are not registered (404) until the OIDC mode is implemented. Backend admin endpoints follow the same rule. Residual risk (unauthenticated pages in dev/test) recorded for the risk owner. No personal data is handled. |
| Quality, reliability, operability | Pass. Structured audit events for every write, validation and dependency failures logged without sensitive data. |
| Testing (unit, integration, e2e; 90% coverage) | Pass. Test plan covers all three levels; coverage measured with the existing Jest coverage setup. |
| Service architecture | Pass. No new services; the existing UI talks to the existing backend over a documented interface ([contracts/](./contracts/)) and only the backend accesses the data store. Admin code is isolated in its own route and data modules so it does not couple to the submission journey. |

**Post-design re-check**: unchanged; the one risk (authentication deferred) is mitigated by the production registration guard described in [research.md](./research.md).

## Project Structure

### Documentation (this feature)

```text
specs/004-lookup-data-admin/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── admin-pages.md
│   └── backend-admin-api.md
└── tasks.md              # created later by /speckit-tasks
```

### Source Code (repository root)

```text
services/adts-ui/
├── src/
│   ├── app.js                          # register admin routes when admin access is enabled
│   ├── auth.js                         # admin routes opt out of the practice sign-in; OIDC for super-admins plugs in later
│   ├── adminAccess.js                  # NEW: ADMIN_ACCESS_MODE handling and production guard
│   ├── backend/lookups.js              # NEW: calls the backend admin API
│   ├── lookups/definitions.js          # NEW: nine types: number, label, code, fields, input types
│   ├── routes/lookups/{menu,edit,create,delete}.js   # NEW
│   └── views/lookups/{menu,edit,create,delete}.njk, macros/{lookupPagination,lookupField}.njk   # NEW
└── tests/{unit,component,accessibility,integration,routes}/   # extended

services/adts-backend/
├── src/
│   ├── app.js                          # register admin routes when admin access is enabled
│   ├── routes/adminLookups.js          # NEW: /admin/lookups endpoints
│   ├── data/lookups/{definitions,repository,validation,dependencies}.js   # NEW
│   └── (existing data/handlers unchanged)
└── tests/{unit,integration,routes,contract}/   # extended

tests/e2e/admin/lookups.spec.js         # NEW Playwright journey
package.json                            # dev scripts set ADMIN_ACCESS_MODE=none locally
```

**Structure Decision**: Existing two-service web application layout. Everything for this feature lives in new, clearly named modules inside `adts-ui` and `adts-backend`; no new deployable, Dockerfile, pipeline job or dev port is needed.

## Complexity Tracking

| Departure | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| Wide, in-row editable table instead of one record per page | Required to match the production menu and edit pages exactly | A per-item form is more standard GOV.UK but changes the established admin workflow |
| Admin routes living in the same UI as the practice journey | Direct instruction: no extra services | A separate admin service was rejected by the team; mitigated by isolated modules and the admin access switch |
