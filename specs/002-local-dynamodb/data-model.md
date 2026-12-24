# Data Model: Local DynamoDB Test Tables

The local DynamoDB instance mirrors only the Backend-owned data: reference data and authenticated CI-to-LIMS mappings. LIMS owns submissions and drafts. E2E tests use the in-memory LIMS mock for draft creation, updates, search, retrieval, and cancellation.

The production model is documented in [docs/test-database.md](../../docs/test-database.md). Table definitions live in [local/dynamodb/tables/](../../local/dynamodb/tables/) and synthetic fixtures in [local/dynamodb/seed/](../../local/dynamodb/seed/).

All tables use on-demand billing (`PAY_PER_REQUEST`), which is the local equivalent of the production setting and needs no capacity planning.

## Table: `adts-reference-data`

| Key | Attribute | Notes |
|-----|-----------|-------|
| Partition key | `PK` (String) | `REF#<TYPE>`, or `REF#<TYPE>#SPECIES#<speciesCode>` for dependent lists such as breeds and purposes |
| Sort key | `SK` (String) | `ORDER#<NNNN>#<code>` so items sort in display order |

| Index | Keys | Projection | Used for |
|-------|------|-----------|----------|
| `ByCode` | `GSI1PK` / `GSI1SK` | ALL | Look up an item by type and code (`CODE#<TYPE>` / `<code>`) |
| `ByName` | `GSI2PK` / `GSI2SK` | ALL | Look up by name (`NAME#<TYPE>` / lowercase name) |
| `ByAvian` | `GSI3PK` / `GSI3SK` | ALL | Species by avian flag (`AVIAN#SPECIES#1` or `#0`); the species `GSI3SK` matches `SK` |

**Access pattern used by the Backend**: `GET /GetSpecies` queries `PK = REF#SPECIES` on the base table and pages through results using `ExclusiveStartKey`. See [species.js](../../services/adts-backend/src/data/species.js).

## Table: `adts-ci-lims-mapping`

| Key | Attribute | Notes |
|-----|-----------|-------|
| Partition key | `PK` (String) | The authenticated CI subject |

Attributes: `ciID` (customer ID), `organisationId`, `firstName`, `lastName`, `limsId`. New
users are created with an empty `limsId` when they first authenticate. No
indexes. The Backend uses this mapping to obtain the trusted LIMS practice ID
for draft operations; a browser-supplied `pvsId` is not trusted. Users remain
blocked until `limsId` is configured.

## Synthetic fixtures

All values are synthetic. The seeded state is loaded by `test-db.sh reset` (default) and by `SEED_DATA=true` at start-up. It includes reference records for common species and associated animal details, plus CI-to-LIMS mapping records for local authentication tests.

No submission or draft records are stored in DynamoDB or included in its fixtures. Draft E2E state lives in the LIMS mock's in-memory store and is cleared by restarting the mock or calling its reset endpoint.

## Empty state

With `SEED_DATA=false`, the two tables are created with their keys and indexes but contain no items. Queries return an empty result, and database failures must be reported as errors rather than successful empty results.

## Validation rules

- Every seed item must include the table's key attributes (`PK`, and `SK` for reference data).
- Index attributes are present only on items that should appear in that index. Items without `GSI*` attributes are omitted from the index (sparse index behaviour).
- Seed files must stay within 25 items per table per batch (`init.sh` enforces this).
- No seed value may be a real person, practice, animal, or identifier.

## Test-run identifier

Each test run exports `TEST_RUN_ID`. Any test that writes DynamoDB items must include it in a key or attribute, so runs can be told apart. The current DynamoDB integration tests do not write records.
