#!/usr/bin/env bash

set -euo pipefail

ENV="${1:?Environment required (dev, tst, pre, prd)}"
ENVIRONMENT=$(echo $ENV  | tr '[:upper:]' '[:lower:]')
SEED_FILE_PREFIX="${2:?Seed file prefix required}"
ENVIRONMENT_PREFIX="${ENVIRONMENT}ldncda"
TABLE_NAME="${ENVIRONMENT}ldncda-reference-data"

AWS_REGION="${AWS_REGION:-eu-west-2}"

MAX_RETRIES=10
BASE_DELAY=1
SEED_SOURCE=local/dynamodb/$( [ "$ENVIRONMENT" == "prd" ] && echo "prd_seed" || echo "test_seed" )

echo "=========================================="
echo "Upload Settings"
echo "=========================================="
echo "Environment:            $ENVIRONMENT"
echo "Table:                  $TABLE_NAME"
echo "Seed data location:     $SEED_SOURCE"
echo "Seed file prefix:       $SEED_FILE_PREFIX"
echo "AWS Region:             $AWS_REGION"
echo "MAX Retries:            $MAX_RETRIES"
echo "BASE DELAY:             $BASE_DELAY"
echo "=========================================="

############################################################
# INITIALISATION
############################################################
if [[ ! -d "$SEED_SOURCE" ]]; then
    echo "ERROR: Seed directory does not exist: $SEED_SOURCE"
    exit 1
fi

shopt -s nullglob

FILES=("$SEED_SOURCE"/"$SEED_FILE_PREFIX"-*)

VALID_FILES=()

for file in "${FILES[@]}"; do
    [[ -f "$file" ]] && VALID_FILES+=("$file")
done

if [[ ${#VALID_FILES[@]} -eq 0 ]]; then
    echo "ERROR: No adts-ref-data-* files found"
    exit 1
fi

############################################################
# PHASE 1 - VALIDATE ALL SEED FILES
############################################################

echo "========================================"
echo "Validating DynamoDB seed files"
echo "========================================"

TOTAL_ITEMS=0
VALIDATION_FAILED=0

for file in "${VALID_FILES[@]}"; do

    echo "Validating: $file"

    target_file=$(mktemp)
    cat $file | sed "s/\[env_prefix\]/${ENVIRONMENT_PREFIX}/g" > $target_file
    if ! jq -e --arg table "$TABLE_NAME" '

        # Validate DynamoDB attribute values recursively
        def valid_attribute:
            if type != "object" or (keys | length) != 1 then
                false
            elif has("S") then
                .S | type == "string"
            elif has("N") then
                .N | type == "string" and
                    test("^-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?$")
            elif has("BOOL") then
                .BOOL | type == "boolean"
            elif has("NULL") then
                .NULL == true
            elif has("B") then
                .B | type == "string"
            elif has("SS") then
                .SS | type == "array" and
                    length > 0 and
                    all(.[]; type == "string")
            elif has("NS") then
                .NS | type == "array" and
                    length > 0 and
                    all(.[]; type == "string")
            elif has("BS") then
                .BS | type == "array" and
                    length > 0 and
                    all(.[]; type == "string")
            elif has("L") then
                .L | type == "array" and
                    all(.[]; valid_attribute)
            elif has("M") then
                .M | type == "object" and
                    all(.[]; valid_attribute)
            else
                false
            end;

        # Validate an individual PutRequest
        def valid_put_request:
            type == "object" and
            (keys == ["PutRequest"]) and
            (.PutRequest | type == "object") and
            (.PutRequest | keys == ["Item"]) and
            (.PutRequest.Item | type == "object") and
            (.PutRequest.Item | length > 0) and

            # Validate partition and sort keys
            (.PutRequest.Item.PK | type == "object" and
                has("S") and (.S | type == "string" and length > 0)) and

            (.PutRequest.Item.SK | type == "object" and
                has("S") and (.S | type == "string" and length > 0)) and

            # Validate every attribute
            (.PutRequest.Item | all(.[]; valid_attribute));

        # Validate entire seed file
        type == "object" and
        (keys == [$table]) and
        (.[$table] | type == "array") and
        (.[$table] | length > 0 and length <= 25) and
        (.[$table] | all(.[]; valid_put_request))

    ' "$target_file" > /dev/null; then

        echo "ERROR: Invalid seed file: $file"
        VALIDATION_FAILED=1
        continue
    fi

    ITEM_COUNT=$(
        jq --arg table "$TABLE_NAME" \
            '.[$table] | length' \
            "$target_file"
    )

    echo "VALID: $ITEM_COUNT items"

    TOTAL_ITEMS=$((TOTAL_ITEMS + ITEM_COUNT))

done

if [[ "$VALIDATION_FAILED" -ne 0 ]]; then
    echo "========================================"
    echo "ERROR: Seed file validation failed"
    echo "No DynamoDB updates have been performed"
    echo "========================================"
    exit 1
fi

echo "========================================"
echo "All seed files validated successfully"
echo "Files: ${#VALID_FILES[@]}"
echo "Items: $TOTAL_ITEMS"
echo "========================================"

############################################################
# PHASE 2 - UPLOAD SEED DATA
############################################################

echo "Starting DynamoDB upload..."

UPLOADED_ITEMS=0

# Temporary files are created once and reused
request_file=$(mktemp)
response_file=$(mktemp)

cleanup() {
    rm -f "$request_file" "$response_file" "${request_file}.new"
}

trap cleanup EXIT

for file in "${VALID_FILES[@]}"; do

    echo "Uploading: $file"

    target_file=$(mktemp)
    cat $file | sed "s/\[env_prefix\]/${ENVIRONMENT_PREFIX}/g" > $target_file
    ITEM_COUNT=$(
        jq --arg table "$TABLE_NAME" \
            '.[$table] | length' \
            "$target_file"
    )
    echo $ITEM_COUNT
    # Seed file already contains the table name and PutRequests.
    # Wrap it in the RequestItems structure expected by AWS CLI.
    # causes an error on locally run DynamoDB containeer #jq '{RequestItems: .}' "$target_file" > "$request_file"

    attempt=0

    while true; do

        aws dynamodb batch-write-item \
            --request-items "file://$target_file" \
            --region "$AWS_REGION" \
            --no-cli-pager \
            --output json > "$response_file"

        UNPROCESSED_COUNT=$(
            jq --arg table "$TABLE_NAME" \
                '.UnprocessedItems[$table] // [] | length' \
                "$response_file"
        )

        if [[ "$UNPROCESSED_COUNT" -eq 0 ]]; then

            echo "SUCCESS: $file ($ITEM_COUNT items)"

            UPLOADED_ITEMS=$((UPLOADED_ITEMS + ITEM_COUNT))

            break
        fi

        attempt=$((attempt + 1))

        if [[ "$attempt" -ge "$MAX_RETRIES" ]]; then

            echo "ERROR: $UNPROCESSED_COUNT items remain unprocessed"
            echo "File: $file"

            exit 1
        fi

        delay=$((BASE_DELAY * (2 ** (attempt - 1))))

        echo "$UNPROCESSED_COUNT items unprocessed"
        echo "Retrying in ${delay}s (attempt $attempt/$MAX_RETRIES)"

        # Retry only the unprocessed requests
        jq '{RequestItems: .UnprocessedItems}' \
            "$response_file" > "${request_file}.new"

        mv "${request_file}.new" "$request_file"

        sleep "$delay"

    done
    break  # Remove this break to process all files
done

############################################################
# SUMMARY
############################################################

echo "========================================"
echo "DynamoDB reference data upload complete"
echo "========================================"
echo "Table:          $TABLE_NAME"
echo "Files:          ${#VALID_FILES[@]}"
echo "Expected items: $TOTAL_ITEMS"
echo "Uploaded items: $UPLOADED_ITEMS"
echo "========================================"

if [[ "$TOTAL_ITEMS" -ne "$UPLOADED_ITEMS" ]]; then
    echo "ERROR: Uploaded item count mismatch"
    exit 1
fi

echo "SUCCESS: All reference data uploaded"