#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../../.." && pwd)"
jmeter_image="qainsights/jmeter:5.6.3"

if [[ -z "${JMETER_TARGET_URL:-}" ]]; then
  echo "JMETER_TARGET_URL is required, for example http://host.docker.internal:3100/health" >&2
  exit 2
fi

target_details="$(node -e '
  const target = new URL(process.argv[1])
  if (!["http:", "https:"].includes(target.protocol)) {
    throw new Error("JMETER_TARGET_URL must use HTTP or HTTPS")
  }
  if (target.username || target.password) {
    throw new Error("JMETER_TARGET_URL must not contain credentials")
  }
  const port = target.port || (target.protocol === "https:" ? "443" : "80")
  console.log([
    target.protocol.slice(0, -1),
    target.hostname,
    port,
    `${target.pathname}${target.search}`
  ].join("\t"))
' "$JMETER_TARGET_URL")"
IFS=$'\t' read -r target_protocol target_host target_port target_path <<< "$target_details"

threads="${JMETER_THREADS:-1}"
ramp_up_seconds="${JMETER_RAMP_UP_SECONDS:-1}"
loops="${JMETER_LOOPS:-1}"
connect_timeout_ms="${JMETER_CONNECT_TIMEOUT_MS:-3000}"
response_timeout_ms="${JMETER_RESPONSE_TIMEOUT_MS:-5000}"

require_positive_integer() {
  local name="$1"
  local value="$2"
  if [[ ! "$value" =~ ^[0-9]+$ ]] || (( value < 1 )); then
    echo "$name must be a positive integer" >&2
    exit 2
  fi
}

require_non_negative_integer() {
  local name="$1"
  local value="$2"
  if [[ ! "$value" =~ ^[0-9]+$ ]]; then
    echo "$name must be a non-negative integer" >&2
    exit 2
  fi
}

require_positive_integer "JMETER_THREADS" "$threads"
require_non_negative_integer "JMETER_RAMP_UP_SECONDS" "$ramp_up_seconds"
require_positive_integer "JMETER_LOOPS" "$loops"
require_positive_integer "JMETER_CONNECT_TIMEOUT_MS" "$connect_timeout_ms"
require_positive_integer "JMETER_RESPONSE_TIMEOUT_MS" "$response_timeout_ms"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required to run the JMeter test" >&2
  exit 2
fi
docker info >/dev/null

run_id="$(date -u +%Y%m%dT%H%M%SZ)-$$"
results_dir="$repo_root/test-results/jmeter/$run_id"
mkdir -p "$results_dir"

if ! docker run --rm \
  --add-host host.docker.internal:host-gateway \
  --user "$(id -u):$(id -g)" \
  --volume "$script_dir:/tests:ro" \
  --volume "$results_dir:/results" \
  "$jmeter_image" \
  -n \
  -t /tests/health-smoke.jmx \
  -JtargetProtocol="$target_protocol" \
  -JtargetHost="$target_host" \
  -JtargetPort="$target_port" \
  -JtargetPath="$target_path" \
  -Jthreads="$threads" \
  -JrampUpSeconds="$ramp_up_seconds" \
  -Jloops="$loops" \
  -JconnectTimeoutMs="$connect_timeout_ms" \
  -JresponseTimeoutMs="$response_timeout_ms" \
  -Jjmeter.save.saveservice.output_format=csv \
  -Jjmeter.save.saveservice.print_field_names=true \
  -l /results/results.jtl \
  -j /results/jmeter.log \
  -e \
  -o /results/html
then
  echo "JMeter execution failed. Results, if produced, are in $results_dir" >&2
  exit 1
fi

if ! node "$script_dir/verify-results.mjs" "$results_dir/results.jtl"; then
  echo "JMeter reported failed samples. Full results are in $results_dir" >&2
  exit 1
fi

printf 'JMeter results: %s\n' "$results_dir"
