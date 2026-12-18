# UI-to-Backend Method Contract

The UI calls methods provided by `adts-backend`. These names identify the current operations; they do not prescribe HTTP routes or transport details. LIMS owns durable drafts and submissions. DynamoDB is used only for reference data and trusted CI-to-LIMS mappings; the UI must not connect directly to DynamoDB or LIMS.

## `createUpdateDraft`

Creates a LIMS draft on the first Continue after client details, or updates that draft on subsequent progressions.

- **Input**: Current complete form snapshot and the LIMS draft ID when updating an existing draft.
- **Wire contract**: `POST /drafts` with the serialized LIMS draft payload. For create, `draftSubmissionId` is `null`; for update, it is the existing LIMS ID. The Backend returns the LIMS draft ID as `draftId`. The UI does not send page metadata, owner IDs, or revisions.
- **Behavior**: The Backend resolves the authenticated CI subject to a trusted PVS ID and overwrites any caller-supplied `pvsId` before forwarding the create/update to the Submission Service.
- **Continue behavior**: Each successful Continue on an implemented submission page saves its complete updated snapshot before redirecting. The UI updates its Yar state only after the backend confirms the write; on failure it stays on the page and displays an error.
- **Timing**: The initial create occurs only after the client-details page is complete and Continue is clicked. Later page saves update the same LIMS draft ID.
- **Output**: LIMS draft ID, retained as `draftId` in the current Yar session.
- **Errors**: Validation, mapping/authorization failure, unavailable Backend/Submission Service/LIMS, or LIMS rejection. After LIMS retries are exhausted, the user sees instructions to try again later or contact ADTS.

## `getDraft`

Loads one LIMS draft when a user resumes it, including from a new UI session.

- **Input**: Draft ID.
- **Behavior**: Resolve the authenticated CI subject to its trusted PVS ID and retrieve the matching draft through the Submission Service.
- **Output**: LIMS draft record. The UI deserializes its fields into form state and infers page progress when Yar metadata is unavailable.
- **Errors**: Not found or not authorized, mapping failure, or unavailable Backend/Submission Service/LIMS.

The `lastSavedPage` value is UI session metadata only and is not stored in LIMS. When the current Yar session is unavailable, the UI infers the saved page from the persisted LIMS fields.

Local mock authentication must resolve through a fixture-backed CI-to-LIMS mapping; draft ownership is always derived server-side.

## `deleteDraft`

Requests cancellation of a LIMS draft after the user confirms the action.

- **Input**: LIMS draft ID.
- **Behavior**: Resolve the trusted PVS ID and submit a cancellation request through the Submission Service.
- **Errors**: LIMS business rejection or exhausted transient retries; the UI must not report cancellation success without confirmation.

## Draft search

The dashboard searches LIMS submissions through the Backend's `/submissions` route. Draft records are identified by their LIMS draft ID and status; they are not merged with local DynamoDB records.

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

Confirms the fully validated LIMS draft through the Backend's submission integration.

- **Input**: LIMS-assigned draft ID and any final confirmation data required by the Backend contract.
- **Behavior**: Confirm the saved draft through `adts-submissions-service` to LIMS. Do not assume a retried mutation is idempotent; the LIMS guarantee is unconfirmed. No payment is taken in this journey.
- **Output**: Confirmed submission status and print-document references required for the final stage. The UI does not require the LIMS-generated submission identifier.
- **Errors**: Incomplete report/order, lifecycle conflict, or downstream failure. The UI must not show a success confirmation unless completion is confirmed.

## Cross-cutting behavior

- The UI follows the backend's documented request and response types and does not infer routes from method names.
- The Backend derives the trusted PVS ID from the authenticated server-side principal's CI-to-LIMS mapping; it is never accepted as a user-controlled value.
- The UI updates Yar session working state after confirmed Backend success; it does not show a progression as saved when the Backend/Submission Service/LIMS call fails.
- DynamoDB reference data, CI-to-LIMS mappings, AWS credentials, and infrastructure configuration are outside this UI contract.
- The method list is not exhaustive; additional backend methods may be added as the form and approved field set are refined.
