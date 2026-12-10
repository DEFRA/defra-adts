# Data Model: Lookup Data Administration

No new tables. All records live in the existing reference-data table. Fields below are the stored attributes observed in the seed data; the page columns are exactly these fields (plus the row position and Delete).

## Common record attributes

| Attribute | Notes |
|-----------|-------|
| `PK` | `REF#<TYPE>` |
| `SK` | `ORDER#<4-digit display order>#<code>` for most types; breeds and purposes: `ORDER#<nnnn>#<speciesCode>#<code>` |
| `type` | Type name, for example `SPECIES` |
| `code` | Unique within the type (within the species for breeds and purposes); fixed after creation |
| `index` | Whole number display order. When left blank on create, defaults to the highest existing `index` for the type plus one (end of list); the first item of an empty type gets 0 |
| `GSI1PK`/`GSI1SK` | ByCode index keys, rebuilt on every write |
| `GSI2PK`/`GSI2SK` | ByName index keys, on types that use them today |
| `version` | NEW, additive. Whole number, incremented on every update; missing means 0 |
| `updatedAt`, `updatedBy` | NEW, additive. ISO timestamp and user identifier (`unauthenticated` until sign-in exists) |

## Lookup types

| No. | Menu label | Code | Partition (`PK`) | Editable fields (input type) |
|-----|------------|------|------------------|------------------------------|
| 1 | Age Categories | `age_categories` | `REF#AGE_CATEGORY` | description (text), code (text, fixed after create), isAvian (check box), index (number) |
| 2 | Clinical Signs | `clinical_signs` | `REF#CLINICAL_SIGN` | description, code, isAvian (check box), index |
| 3 | Counties | `counties` | `REF#COUNTY` | name (text), code, index |
| 4 | Organic Environment | `organic_environment` | `REF#ORGANIC_ENVIRONMENT` | description, code, forAvianSpecies (check box), index |
| 5 | Sex Groups | `sex_groups` | `REF#SEX_GROUP` | description, code, excludeAvian (check box), index |
| 6 | Species | `species` | `REF#SPECIES` | description, code, mostCommon, isAvian, isMammal, isRuminant (check boxes), index |
| 7 | Species Animal Breeds | `species_animal_breeds` | `REF#SPECIES_ANIMAL_BREED` | speciesCode (selection of species), description, code, index |
| 8 | Species Animal Purposes | `species_animal_purposes` | `REF#SPECIES_ANIMAL_PURPOSE` | speciesCode (selection), description, code, isAvian (check box), index |
| 9 | Species Housings | `species_housings` | `REF#SPECIES_HOUSING` | description, code, isAvian (check box), index |

The number N in `crud/N/edit` is the "No." column. Type 6 (Species) and `crud/6/edit` match production.

## Validation rules (backend authoritative, admin UI mirrors for fast feedback)

| Field | Rule |
|-------|------|
| `code` | Required, trimmed, 1 to 50 characters, letters, digits, hyphen, underscore, full stop; compared case-insensitively for uniqueness within the type (within the species for breeds and purposes); not changeable after creation |
| `description` / `name` | Required, trimmed, 1 to 200 characters |
| boolean fields | true or false; an unticked check box means false |
| `index` | Whole number from 0 to 9999; duplicates allowed, ties ordered by code |
| `speciesCode` | Required for breeds and purposes; must be an existing species code |
| Bulk create | 1 to 10 completed rows; fully blank rows ignored; any invalid row rejects the whole submission and reports the row and field; duplicate codes within the submission are rejected |

## Relationships and rules

- Species 1 ... many Species Animal Breeds and Species Animal Purposes (through `speciesCode`). Deleting a species is refused while any breed or purpose references its code.
- Species Housings, Age Categories, Clinical Signs, Counties, Organic Environment and Sex Groups have no dependants.
- Submissions keep their stored values and are unaffected by deletes.

## State and transitions

| Action | Effect on the record |
|--------|----------------------|
| Create | Put with `version` 1, index keys built, `updatedAt`/`updatedBy` set; conflict if code already exists |
| Update (no `index` change) | Conditional update on the loaded `version`; `version` + 1 |
| Update (`index` changed) | Transaction: delete old sort key, put new one, both conditional on the loaded `version` |
| Delete | Conditional delete on the loaded `version`; refused for a species with dependants |

## Derived values

- Page position: items sorted by `index` then `code`; row number = position in the full ordered list (page 2 starts at 51).
- Page count = ceiling(total matching items / 50).
