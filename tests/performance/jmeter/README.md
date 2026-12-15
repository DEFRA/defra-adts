# JMeter performance tests

This folder contains repository-owned JMeter test plans. JMeter and Java run in the pinned `qainsights/jmeter:5.6.3` Docker image; neither is an application dependency.

## Prerequisites

- Node.js 24.x, as used by the root project.
- Docker with a running Docker engine.
- A locally running ADTS service or another explicitly approved test environment.

## Run the starter test

Start the submissions service locally in one terminal:

```bash
PORT=3100 \
LIMS_BASE_URL=http://localhost:8500 \
LIMS_ALLOW_HTTP=true \
npm start --prefix services/adts-submissions-service
```

In another terminal, run the low-load health check from the repository root:

```bash
JMETER_TARGET_URL=http://host.docker.internal:3100/health npm run test:performance
```

`JMETER_TARGET_URL` is required. The host must be reachable from inside Docker; use `host.docker.internal` rather than `localhost` when targeting a service running on the host. On Linux, the runner maps `host.docker.internal` to the Docker host gateway.

The test defaults to one thread and one request. Optional environment variables control the run:

| Variable | Default | Description |
|---|---:|---|
| `JMETER_THREADS` | `1` | Number of concurrent virtual users |
| `JMETER_RAMP_UP_SECONDS` | `1` | Ramp-up period |
| `JMETER_LOOPS` | `1` | Requests per virtual user |
| `JMETER_CONNECT_TIMEOUT_MS` | `3000` | Connection timeout |
| `JMETER_RESPONSE_TIMEOUT_MS` | `5000` | Response timeout |

Use only conservative settings against environments approved for testing. Do not run this test against production. The runner rejects URLs containing credentials; avoid putting secrets in query parameters because the target URL is included in JMeter results.

## Results and scope

Each run writes a JTL result file, JMeter log, and HTML report to a unique folder under `test-results/jmeter/`. These generated files are git-ignored. The runner fails when JMeter cannot run, produces no samples, or reports any failed HTTP 200 assertion.

The health endpoint test validates connectivity, the Docker runner, assertions, and report generation. It is not representative of normal application load and does not establish a performance baseline. Agree on a representative API or journey, target environment, load profile, and acceptance thresholds before using JMeter for performance sign-off.

JMeter drives HTTP requests; it does not execute browser JavaScript or measure page rendering. Use the existing Playwright suite for browser journeys. CI automation for JMeter is not part of this initial setup.
