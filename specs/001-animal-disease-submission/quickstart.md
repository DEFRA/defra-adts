# Quickstart: Animal Disease Submission

## Prerequisites

- Node.js 24.x and npm.
- Dependencies installed for `services/adts-ui`, `services/adts-backend`, and `services/adts-submissions-service`.
- Local DynamoDB for reference data and CI-to-LIMS mappings only; it is not used for draft storage.
- The local LIMS mock, which supports draft create/update, LIMS-generated draft IDs, retrieval, search, and cancellation in memory.
- A configured `SESSION_SECRET` of at least 32 characters for the UI and service URLs:
  - UI `BACKEND_SERVICE_URL`
  - Backend `SUBMISSIONS_SERVICE_URL`, `DYNAMODB_ENDPOINT`, AWS region, and local dummy credentials
  - Submissions service `LIMS_BASE_URL`, `LIMS_PREFIX`, and `LIMS_ALLOW_HTTP=true` for the local mock

## Start the services

Start the local DynamoDB and LIMS mock from the repository root:

```bash
./local/dynamodb/test-db.sh up
npm run mock:lims
```

Run each service in a separate terminal:

```bash
PORT=9180 LIMS_BASE_URL=http://localhost:8500 LIMS_PREFIX=/LIMSRestAPi/ LIMS_ALLOW_HTTP=true npm start --prefix services/adts-submissions-service
NODE_ENV=development AUTH_MODE=mock AUTH_MOCK_SUBJECT=user-456 \
DYNAMODB_ENDPOINT=http://localhost:8000 AWS_REGION=eu-west-2 \
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local PORT=9182 \
SUBMISSIONS_SERVICE_URL=http://localhost:9180 npm start --prefix services/adts-backend
AUTH_MODE=mock PORT=9181 SESSION_SECRET=test-session-secret-with-at-least-32-characters BACKEND_SERVICE_URL=http://localhost:9182 npm start --prefix services/adts-ui
```

The local DynamoDB fixture maps `user-456` to the LIMS practice `PVS001`. The first Continue after client details creates a LIMS draft and returns its ID; every later page updates the same draft. `LIMS_MAX_RETRIES`, `LIMS_RETRY_BASE_DELAY_MS`, and `LIMS_RETRY_MAX_DELAY_MS` optionally configure bounded retries and backoff.

## Validate the journey

1. Open `http://localhost:9181` and start a new animal disease report.
2. Complete the mandatory stages in order, add at least one test kit, enter a delivery address, and review the report.
3. Verify the UI obtains form options through the appropriate lookup methods, and each successful Continue calls `createUpdateDraft` with the complete form snapshot and saved page before redirecting.
4. Start a new browser session, search for the LIMS draft and call `getDraft` to reopen it. The form values are restored from LIMS; page progress is inferred from saved fields when session metadata is unavailable.
5. Submit the report using `completeSubmission` and verify LIMS receives the LIMS-assigned draft ID and selected tests, then returns a confirmed submission with no payment request.
6. Verify a confirmed submission displays document references without requiring the UI to know the submission ID. Exhausted retries must not display success and must tell the user to try again later or contact ADTS; verify mutation idempotency/reconciliation with the LIMS owner before production.
7. Repeat with an empty basket, invalid report answers, unavailable kit, Backend/Submission Service outage, and LIMS outage. Ensure the user cannot bypass required steps and, after LIMS retries are exhausted, sees instructions to try again later or contact ADTS.

## Test commands

Run the suites in constitution order:

```bash
npm run test:unit --prefix services/adts-ui
npm run test:integration --prefix services/adts-ui
npm run test:routes --prefix services/adts-ui
npm test --prefix services/adts-backend
npm test --prefix services/adts-submissions-service
npm run test:e2e:chromium
```

Use the service-specific Jest commands available in each `package.json` if test selectors are organized differently during implementation. Also run service lint/build commands and the configured coverage report; new code must meet the constitution's 90% coverage threshold or have an approved exception.

See [data-model.md](./data-model.md) and [backend-methods.md](./contracts/backend-methods.md) for the expected persisted state and UI-to-backend method boundary.
