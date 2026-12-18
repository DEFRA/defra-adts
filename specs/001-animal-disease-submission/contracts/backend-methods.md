# UI-to-Backend Method Contract

The UI calls methods provided by `adts-backend`. These names identify the current expected operations; they do not prescribe HTTP routes, transport details, or the backend's storage implementation. The backend owns draft persistence. The UI must not connect directly to DynamoDB or require table/region/credential configuration.

## `createUpdateDraft`

Creates a draft on the first saved progression, or updates an existing draft on subsequent progressions.

- **Input**: Current complete form snapshot, stable page key being saved, and draft ID/revision when updating an existing draft.
- **Wire contract**: `POST /drafts` with `{ "lastSavedPage": "...", "formData": { ... } }` to create, or with `draftId` and `revision` added to update. The backend returns the internal draft ID, user-facing display reference, new revision, saved page, and update timestamp. Owner identity is never accepted in the request body.
- **Allowed page keys**: `clientDetails`, `animalDetails`, `clinicalHistory`, `chooseTests`, `basket`, `deliveryAddress`, `reviewSubmit`, and `printDocuments`. These are stable identifiers, not display labels.
- **Behavior**: Persist the full snapshot and current page; report a conflict rather than silently overwrite a newer revision.
- **Continue behavior**: Each successful Continue on an implemented submission page saves its complete updated snapshot before redirecting. The UI updates its Yar state only after the backend confirms the write; on failure it stays on the page and displays an error.
- **Local development**: The backend may use `LOCAL_DRAFT_OWNER_ID` when no authenticated principal is present and `NODE_ENV=development`. Other environments must derive the owner from the authenticated principal.
- **Output**: Internal draft ID, display reference, updated revision, and saved page/state needed by the UI session.
- **Errors**: Validation, revision conflict, unavailable backend/storage dependency, or oversized/unsupported draft.

## `getDraft`

Loads one draft when a user resumes it, including from a new UI session.

- **Input**: Draft ID.
- **Behavior**: Return only a draft the authenticated user is authorized to access.
- **Output**: Complete saved form data, display reference when present, current revision, lifecycle status, and last saved page key.
- **Errors**: Not found or not authorized, or unavailable backend/storage dependency.

For the current UI routes, `lastSavedPage` uses one of these stable keys: `submission-01-client-details`, `submission-02-species`, `submission-02-animal-details`, or `submission-03-clinical-history`. The UI must reject an unknown key rather than restarting the journey.

Authentication is not yet available. Local development temporarily supplies `LOCAL_DRAFT_OWNER_ID=user-456` to the UI, which forwards it as `x-local-draft-owner-id`; the backend honors that header only with `NODE_ENV=development`. This fixed local identity is not a production authentication mechanism. Replace it with the confirmed trusted-principal integration before enabling draft access in a deployed environment.

## `getClients`

Retrieves clients available to the current user for the Client details stage.

- **Input**: User context supplied by the trusted backend integration; no owner identity should be trusted from arbitrary form fields.
- **Output**: Client records/options suitable for rendering in the existing client-selection form.
- **Errors**: Backend or downstream lookup failure, surfaced to the user without presenting an empty success result.
- On the submission pages, a client lookup failure is shown as an explicit error; it must not be presented as a missing or empty client record.

## `getCounties`

Retrieves the county options needed for client or delivery-address forms.

- **Output**: County records/options suitable for rendering in a GOV.UK select control.
- **Errors**: Backend or downstream lookup failure; do not silently present an empty success result.

## `getSpecies`

Retrieves species options for the Animal details stage.

- **Output**: Species records/options suitable for rendering in the form.
- **Expected wire contract (not yet implemented in `adts-backend`; the UI is built to this shape)**: `GET /GetSpecies` returns `[{ "speciesId": "<string>", "name": "<string>" }]`.
- **Errors**: Backend or downstream lookup failure; do not silently present an empty success result.

## `getAnimalDetails`

Retrieves animal details or reference data needed for the selected report species and Animal details stage.

- **Input**: The selected species and any other context required by the backend method contract.
- **Output**: Animal details/reference data required by the form.
- **Wire contract**: `GET /GetAnimalDetails?speciesId=<id>` (`speciesId` required) returns the following. Every option list may be empty, meaning the field does not apply to the species and the UI omits it. Option `value`s are strings and `label`s are display text.

  ```json
  {
    "speciesId": "2",
    "isAvian": false,
    "isMammal": true,
    "isRuminant": true,
    "ageCategories": [{ "value": "lamb", "label": "Lamb" }],
    "ageUnits": [
      { "value": "DAYS", "label": "Days" },
      { "value": "WEEKS", "label": "Weeks" },
      { "value": "MONTHS", "label": "Months" },
      { "value": "YEARS", "label": "Years" }
    ],
    "purposes": [{ "value": "meat", "label": "Meat" }],
    "keepingTypes": [{ "value": "outdoor", "label": "Outdoor" }],
    "breeds": [{ "value": "texel", "label": "Texel" }],
    "sexes": [{ "value": "ewe", "label": "Ewe" }],
    "organicAccreditationApplicable": true,
    "clinicalSigns": [{ "value": "enteric", "label": "Enteric" }]
  }
  ```

- **Errors**: Invalid selection or backend/downstream lookup failure, surfaced without treating missing data as a successful empty result.

## `getTests`

Retrieves available tests or test kits for the Choose tests stage.

- **Wire contract**: `GET /v1/products?filter=<keyword>&species=<species-id>` through `adts-backend`. The search term is passed to the product search for matching test, disease, or sample terms; species is included when available.
- **Output**: Current selectable tests/kits and the information needed to build the basket.
- **Advisor flow**: The selected species determines the advisor group and available clinical-sign categories. The selected category is sent as the LIMS product-search keyword with the selected species ID; sample-type filtering is applied to returned products.
- **Errors**: Backend or downstream lookup failure; the user must not be allowed to submit a kit selection that cannot be confirmed as available.

## `getDeliveryAddresses`

Retrieves the delivery destination for the current draft from LIMS.

- **Wire contract**: `GET /v1/drafts/{draftId}/delivery-addresses` through `adts-backend`; the backend derives the PVS ID from the trusted user identity and forwards it to `adts-submissions-service`.
- **Output**: The LIMS response, including `singleAddress.address` for a single-lab order. The single address includes the laboratory ID, address lines, phone (`labPhone`), and email (`labEmail`). The UI requires these values before it can confirm and save the delivery destination.
- **Behavior**: The backend verifies that the requesting user owns the draft before retrieving its delivery address. The UI saves the confirmed laboratory ID and contact/address fields with the draft before continuing to review.
- **Errors**: A draft that is not owned by the user, a missing LIMS practice mapping, or an unavailable/invalid upstream response blocks progression and is shown as an explicit error.

## `completeSubmission`

Completes submission of the fully validated report and mandatory test-kit order through the backend's submission integration.

- **Input**: Draft ID, current revision, and any final confirmation data required by the backend method contract.
- **Behavior**: Submit the completed report through `adts-submissions-service` to LIMS, safely supporting retries without creating duplicate submissions. No payment is taken in this journey.
- **Output**: Confirmed submission status and print-document references required for the final stage. The UI does not require the LIMS-generated submission identifier.
- **Errors**: Incomplete report/order, revision or lifecycle conflict, or downstream failure. The UI must not show a success confirmation unless completion is confirmed.

## Cross-cutting behavior

- The UI follows the backend's documented request and response types and does not infer routes from method names.
- Draft ownership is derived from the authenticated server-side principal, or from the explicit local-development owner setting; it is never accepted as a user-controlled owner ID.
- The UI updates Yar session working state after confirmed backend success; it does not show a progression as saved when the backend call fails.
- Backend storage technology, table keys/indexes, AWS credentials, and infrastructure configuration are outside this UI contract.
- The method list is not exhaustive; additional backend methods may be added as the form and approved field set are refined.
