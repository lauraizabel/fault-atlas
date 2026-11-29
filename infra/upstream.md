# Upstream revision record

| Field | Value |
| --- | --- |
| Repository | https://github.com/open-telemetry/opentelemetry-demo |
| Tag | `3.1.0` (latest release tag on 2026-11-29) |
| Commit | `dedc0178918e260823323b8d95005a8cb924b007` (committed 2026-09-18) |
| `main` at inspection time | `10b10b78725e2a7634b425573b1ffc06ae0d3bd2` (not used) |
| Images | `ghcr.io/open-telemetry/demo:3.1.0-<service>` (pinned via `infra/demo.env`; `3.1.0-payment` manifest confirmed to exist) |
| Machine-readable pin | [`upstream.env`](upstream.env) |

## Why a separate checkout, not a submodule or vendored copy

- The demo is a **runtime dependency**, not source we compile or modify. Keeping it
  outside the tree avoids ~14 MB of foreign code and keeps the upstream build/Makefile
  intact.
- `infra/demo.sh verify` enforces the exact commit before every `up`, which gives the
  reproducibility a submodule would, without submodule ergonomics.
- A submodule can be revisited if CI later needs to boot the demo.

## Facts verified in the pinned revision (by reading files, not running)

- **Minimal mode** = `compose.yaml` + `compose.observability.yaml` + `compose.extras.yaml`
  (`make start-minimal`). 25 services, ~6.8 GiB of summed memory limits. No Kafka.
- **Optional AI agent** lives in `compose.agent.yaml` / `make start-agentic`; not used.
- **Collector destinations** (`src/otel-collector/otelcol-config-observability.yml`):
  traces → `jaeger:4317` (OTLP gRPC), metrics → `http://prometheus:9090/api/v1/otlp`,
  logs → `http://opensearch:9200` index `otel-logs` (daily suffix `yyyy-MM-dd`).
- **Flags**: `src/flagd/demo.flagd.json`, bind-mounted read/write into `flagd` at
  `/etc/flagd`. `paymentUnreachable`: variants `off` (false, default) / `on` (true).
- **Fault mechanism** (`src/checkout/main.go:575`): when the flag is true, `chargeCard`
  dials `badAddress:50051` instead of `PAYMENT_ADDR`. The payment service itself is
  untouched — this is a client-side misconfiguration, not a payment outage.
- **Flag evaluation telemetry**: checkout registers `otelhooks.NewTracesHook()`
  (`main.go:209`). Expected to attach flag key/variant to spans — **unverified until a
  trace is captured**; must be stripped from blind evaluation inputs.
  **Verified 2026-11-29:** `feature_flag.evaluation` span events with
  `feature_flag.key=paymentUnreachable`, `feature_flag.result.variant=off` on checkout
  `PlaceOrder` (see `docs/experiments/001-payment-dependency.md` §2.3).
- **First start (2026-11-29):** kafka lookup errors confirmed; product-catalog degraded
  under `GOMEMLIMIT=16MiB`; Locust `ask_agent` task fails against missing `agent` host.

## Upstream defaults we override (see `compose.fault-atlas.yaml`, `demo.env`)

| Upstream default | Risk | Fault Atlas change |
| --- | --- | --- |
| Ports published without host IP (0.0.0.0), incl. Envoy admin 10000, Prometheus 9090, ~20 ephemeral internal ports | LAN exposure of flag UI, admin and backends; Docker bypasses firewalld | All reset; only 8080/9090/16686/9200 on `127.0.0.1` |
| `DEMO_VERSION=latest` | Non-reproducible images | `DEMO_VERSION=3.1.0` |
| Compose project name from directory | Collides/confuses with other stacks | `-p fault-atlas-demo` |

## Known caveats (to verify at first start)

- `.env` sets `IMAGE_VERSION=3.0.0`, which only feeds the `service.version` resource
  attribute; telemetry will report `3.0.0` even with 3.1.0 images. Not changed.
- Minimal mode still loads `otelcol-config-full.yml` (adds `kafkametrics` receiver) and
  exports profiles to `firepit:4317`, neither of which exists in minimal mode. Expect
  collector errors; impact on other pipelines unverified.
- `otel-collector` runs as root with `/` mounted at `/hostfs` and the Docker socket
  mounted. A read-only socket mount does not restrict the Docker API: the collector
  can see every container on this engine. Acceptable for a local lab only.
- Flag `emitRawPii` exists. Fault Atlas never enables it.
