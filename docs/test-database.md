# DynamoDB Data Model

Animal Disease Testing Service

Version 1.0 · 2026

## 1. Overview & Purpose

This document defines the DynamoDB data model for ADTS reference data and authenticated CI-to-LIMS mappings. LIMS is the system of record for submissions and drafts; they are not stored in DynamoDB.

## 2. Table 1 - Reference Data

### Access Patterns

| Reference table(s) | Access patterns |
|---|---|
| `species` | List species; look up by LIMS code; filter avian or common status; search descriptions. |
| `species_animal_breeds` | List breeds for a species, ordered by configured index; use generic breeds when no species-specific entries exist; search descriptions within a species. |
| `species_animal_purposes` | List purposes for a species or avian category, ordered by index; fall back to generic purposes when needed. |
| `species_housings`, `sex_groups`, `age_categories`, `clinical_signs` | List all or filter by avian status; return in configured order; look up by LIMS code. |
| `counties` | List counties; look up by LIMS code or county name. |
| `pvs_practices` | List practices; check uniqueness by name or LIMS code; exclude soft-deleted practices where appropriate. |
| `organic_environment` | List options or look up by LIMS code. |
| `information_messages` | Look up a message by name; list messages for administration. |
| `test_recommendations`, `test_advices` | Progressive filtering by species, sample type, and disease; retrieve matching recommendations, including age category, condition/cause, and tests. |

### Recommended Design

Use one table for reference/configuration records. The partition key groups records by lookup type and, where needed, species. The sort key provides the existing manual ordering.

| Attribute | Purpose |
|---|---|
| `PK` (String) | `REF#<type>` for ordinary lists; `REF#<type>#SPECIES#<speciesCode>` for species-scoped lists. |
| `SK` (String) | `ORDER#<zero-padded-index>#<code>`; records sort in the configured order. |
| `type`, `code`, `description`, `index` | Common attributes; keep entity-specific fields such as boolean `isAvian`, `isMammal`, `isRuminant`, `mostCommon`, `forAvianSpecies`, and `excludeSpeciesLimsCodes` as attributes. |

### Indexes

| Index | Keys | Supports |
|---|---|---|
| ByCode GSI | `GSI1PK=CODE#<type>`, `GSI1SK=<scope>#<code>` | Look up a species, breed, purpose, county, or clinical sign by code. Include species scope for breed/purpose codes. |
| ByName GSI | `GSI2PK=NAME#<type>`, `GSI2SK=<normalizedName>` | County name lookup and practice name checks. |
| ByAvian GSI | `GSI3PK=AVIAN#<type>#<0-or-1>`, `GSI3SK=<SK>` | Ordered avian/non-avian lists without reading and filtering the whole type partition. For species, `GSI3SK` matches `SK`. |

### Example Records

```json
{
  "PK": "REF#SPECIES",
  "SK": "ORDER#0001#CHICKEN",
  "type": "SPECIES",
  "code": "CHICKEN",
  "description": "Chicken",
  "isAvian": false,
  "isMammal": true,
  "isRuminant": true,
  "mostCommon": true,
  "index": 0
}
```

```json
{
  "PK": "REF#COUNTY",
  "SK": "ORDER#0001#AB",
  "type": "COUNTY",
  "code": "AB",
  "name": "Argyll and Bute",
  "index": 0,
  "GSI1PK": "CODE#COUNTY",
  "GSI1SK": "AB",
  "GSI2PK": "NAME#COUNTY",
  "GSI2SK": "argyll and bute"
}
```

## 3. Table 2 - CI LIMS ID Mapping

### Access Patterns

LIMS ID data provides a link between an authenticated ADTS user and their corresponding LIMS ID.

This mapping is resolved during the login process so that the application can
retrieve the LIMS ID associated with the authenticated user. When no mapping
exists, the Backend creates a record from the authenticated identity with an
empty `limsId`; access remains blocked until an administrator configures the
LIMS ID.

The primary access pattern is:

| Access pattern | Description |
|---|---|
| Get LIMS ID by CI ID | Retrieve the LIMS ID associated with a specific authenticated user (CI ID). |

The mapping is one-to-one, with each ADTS user having a single mapping record.
The `limsId` may be empty while the organisation is awaiting configuration.

### Recommended Design

Each user-to-LIMS mapping is stored as a single item, identified by the user's unique ID.

The user ID is used as the table's partition key, providing direct access to the corresponding LIMS ID during login.

| Attribute | DynamoDB type | Key | Purpose |
|---|---|---|---|
| `PK` | String | Partition Key | Unique identifier for the authenticated ADTS user (CI subject). |
| `ciID` | String | — | Customer ID from the authenticated ADTS identity. |
| `organisationId` | String | — | Current organisation from the authenticated identity. |
| `firstName` | String | — | Authenticated user's first name. |
| `lastName` | String | — | Authenticated user's last name. |
| `limsId` | String | — | LIMS ID associated with the user. |

This supports:

```text
Get LIMSID for CIuser:
CIuserId = "USER-123"
```

No sort key or secondary index is required because the table contains a single mapping for each user and the only required access pattern is retrieval by user ID.

### Example Record

```json
{
  "PK": "USER-123",
  "ciID": "USER-123",
  "organisationId": "ORG-456",
  "firstName": "Alex",
  "lastName": "Morgan",
  "limsId": "LIMS-456789"
}
```
