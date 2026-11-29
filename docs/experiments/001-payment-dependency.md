# Experiment 001 — Checkout → payment dependency (`paymentUnreachable`)

**Status:** healthy baseline confirmed after one documented deviation (§2.5). Controller
prepared and dry-run tested (§3). Fault injection **not run** — pending explicit approval.

Environment: [`infra/`](../../infra/README.md), upstream `3.1.0` @
`dedc0178918e260823323b8d95005a8cb924b007`, minimal mode, project `fault-atlas-demo`.
All times UTC. Raw captures live in `captures/baseline/` (gitignored, not sanitized).

## 1. Fault definition (verified in source)

- Flag `paymentUnreachable` in `src/flagd/demo.flagd.json`; variants `off` → `false`
  (default), `on` → `true`.
- `src/checkout/main.go:575`: when `true`, `chargeCard` builds a new gRPC client to
  `badAddress:50051` instead of `PAYMENT_ADDR`. The payment service is not touched.
- Therefore the ground-truth cause is a **checkout-side dependency misconfiguration**,
  not a payment outage.

## 2. Baseline (observed)

Stack started 2026-11-29T21:48:12Z → all 25 containers up by 21:49:30Z. Load generator:
5 users, autostart, ~0.5–0.9 req/s, browser (Playwright) users enabled upstream.

### 2.1 Isolation check (observed 21:49:37Z)

Host listeners: `127.0.0.1:{8080,9090,9200,16686}` only. No 10000, no ephemeral ports.

### 2.2 Signals retrieved

| Signal | Backend / query | Observation |
| --- | --- | --- |
| Trace | `GET 127.0.0.1:16686/jaeger/ui/api/traces/11418cd878c9e2b956b5a192d1c62a87` | Locust session trace (21:52:47–21:53:05Z) containing a full healthy order: `frontend POST /api/checkout` (200) → `checkout PlaceOrder` (10.7 s, `rpc.response.status_code=OK`) → `checkout oteldemo.PaymentService/Charge` span `e81a34e9777bd48f` (48 ms, OK, `server.address=<payment container IP>`) → `payment Charge` span `fe6c09781d837fbf` (`rpc.grpc.status_code=0`) → shipping, cart `EmptyCart`, email 200. |
| Log | OpenSearch `otel-logs-2026-11-29`, term `resource.service.name.keyword=cart`, newest | 21:52:52.627Z, `cart`, severity `Information` (number 9), body `GetCartAsync called with userId={userId}`, `traceId=11418cd8…` → **same trace as above** (log↔trace correlation works). |
| Metric | Prometheus 21:53:54Z, `sum by (service_name)(rate(traces_span_metrics_calls_total{span_kind="SPAN_KIND_SERVER",service_name=~"checkout\|payment\|frontend\|product-catalog"}[5m]))` | frontend 6.78/s, product-catalog 1.82/s; checkout/payment series exist (first sample 0) but had no 5m rate yet — first order completed at ~21:53:05Z. |
| Metric | same time, `histogram_quantile(0.5, … traces_span_metrics_duration_milliseconds_bucket{span_kind="SPAN_KIND_SERVER"}[5m])` | frontend p50 3.4 ms, **product-catalog p50 2091 ms** (2941 ms over [2m] at 21:54:36Z). |

Log volume by service at 21:52:58Z: frontend-proxy 1710 (Envoy access logs, no
severity), otelcol-contrib 932 (168 error), product-catalog 482, load-generator 232,
recommendation 157, cart 144, currency 95, ad 28, shipping 23, quote 8, checkout 3,
payment 1.

### 2.3 Telemetry characteristics that matter for later phases

- **Metric sample interval is 60 s** (OTLP push). `rate()` needs windows ≥ 2m; [1m]
  returns nothing. Span-metric histogram buckets (ms): 2,4,6,8,10,50,100,200,400,800,
  1000,1400,2000,5000,10000,15000,+Inf — quantiles above 15 s are not measurable.
- **Flag labels leak into traces.** OpenFeature `feature_flag.evaluation` span events
  carry `feature_flag.key` and `feature_flag.result.variant`. Observed on checkout
  `PlaceOrder`: `paymentUnreachable/off`, `emitRawPii/off`; on product-catalog
  `GetProduct`: `productCatalogFailure` (some with `result.reason=error`). Payment also
  makes `flagd.evaluation.v2.Service/Resolve*` calls. Blind inputs must drop
  `feature_flag.*` event fields and flagd RPC spans; the `flagd` service itself is out of
  scope for the investigator.
- **Observer effect.** Requests through the proxy (`:8080/jaeger`, `:8080/loadgen`)
  create `frontend-proxy` spans (`router jaeger egress`, `router loadgen egress`).
  Tools must use the direct ports (16686, 9090, 9200), never the proxy.
- **Severity text is inconsistent** (`INFO`/`info`/`Information`); use
  `severity.number`.
- **Host fingerprint in resources**: `host.name`, CPU model, kernel string, container IDs
  and internal 172.19.x.x addresses appear in logs/spans. Strip before publishing.
- No raw card numbers observed in payment spans (`demo.payment.card_type`,
  `card_valid` only) with `emitRawPii=off`. Locust sends synthetic customer data from
  `people.json`; treat as sensitive-by-default anyway.

### 2.4 Baseline problems (observed, unresolved)

1. **product-catalog is degraded.** p50 2–3 s, ~117% CPU, `GOMEMLIMIT=16MiB`, container
   limit 20 MiB. Prometheus (21:54Z): `go_memory_used_bytes` 17,094,920 >
   `go_memory_limit_bytes` 16,777,216, `go_memory_gc_goal_bytes` 4,848,512 —
   consistent with continuous GC near the soft memory limit (**hypothesis**, strongly
   supported, not proven). Consequences: frontend-proxy server errors persist at
   ~0.13/s ([2m] and [5m] at 21:54:36Z), Locust 504s on `/api/products/*` and
   `/api/recommendations`, `PlaceOrder` 10.7 s. Host was also loaded (load avg 10–12 on
   12 cores, Docker Desktop process running alongside).
2. **Load generator calls a non-existent agent.** Locust task `ask_agent` (weight 3)
   POSTs `http://agent:8010/prompt`; in minimal mode it fails 100% with
   `gaierror(-2, 'Name or service not known')`. No env switch exists upstream. It only
   affects load-generator client spans, but it is a permanent error in every window.
3. **Collector noise** (expected from config reading): repeated
   `lookup kafka … no such host` from `kafkametrics`; transient postgres connection
   refused during startup.
4. Early Locust failures (`ConnectionRefused`) were startup-only.

A fault run on top of (1) would confound checkout latency/errors with an unrelated
cause. Resolved in §2.5; (2) and (3) are accepted as known, constant baseline noise.

### 2.5 Baseline after the product-catalog deviation (observed)

Change: `infra/compose.fault-atlas.yaml` sets product-catalog `GOMEMLIMIT=48MiB`,
memory limit `64M` (upstream 16MiB / 20M). Only product-catalog recreated at
2026-11-29T21:57:17Z. Measured at 22:07:38Z, all windows `[5m]` (post-change only):

| Metric | Before (21:53–21:54Z) | After (22:07:38Z) |
| --- | --- | --- |
| product-catalog p50 / p95 (server) | 2091 ms / ≥15000 ms (top bucket) | 1.5 ms / 7.1 ms |
| frontend p50 / p95 | 3.4 ms / — | 2.5 ms / 33 ms |
| checkout p50 / p95 | — | 30 ms / 48 ms |
| payment p50 / p95 | — | 1.1 ms / 5.2 ms |
| Server error rate (frontend-proxy, frontend, checkout) | proxy ~0.13/s | 0 / 0 / 0 |
| `Charge` calls, `increase[10m]` | — | checkout 17.8, payment 18.9 (≈ 2 orders/min) |
| product-catalog Go memory used / limit | 17.1 MB / 16.8 MB | 23.4 MB / 50.3 MB |
| product-catalog CPU | ~117% | ~0% |

Host load average fell from 10–12 to ~7. Expected fault-window sample: ≈ 20 checkout
attempts per 10 min at the upstream 5-user load.

## 3. Fault run (prepared, NOT RUN)

Controller: [`experiments/run-001.sh`](../../experiments/run-001.sh), using
[`infra/flag.sh`](../../infra/flag.sh) and
[`experiments/capture.sh`](../../experiments/capture.sh). Requires `--yes`.

- **Pre-checks:** `infra/demo.sh verify` (pinned commit, flag file pristine) and flagd
  evaluates `paymentUnreachable=off` over OFREP.
- **Windows:** baseline 10 min → fault 10 min → recovery 10 min (≈ 31 min total).
- **Activate:** `flag.sh set paymentUnreachable on` rewrites `defaultVariant` in place
  in the bind-mounted file, then polls OFREP (from inside the Compose network) until
  flagd evaluates `on`. UTC timestamps of request and confirmation go to
  `ground_truth.jsonl`.
- **Restore:** `git checkout` of the flag file, confirmed via OFREP. Runs normally at the
  end of the fault window and from an `EXIT` trap on error or Ctrl-C.
- **Outputs (private, gitignored):** `captures/runs/<neutral run id>/` with
  `manifest.json`, `ground_truth.jsonl`, `controller.log` and raw `capture/` (Prometheus
  ranges at 30 s step, Jaeger samples ≤ 200 traces/service, OpenSearch logs for
  checkout/payment/frontend). The run ID contains no fault information.
- **Dry run (2026-11-29T22:08:10Z):** preflight passed, flag untouched, 5-min capture
  produced all 6 metric ranges, 12 checkout + 12 payment traces, 84 logs.
- **Expected symptoms (to be confirmed):** `/api/checkout` failures at the frontend;
  checkout `PaymentService/Charge` client spans with error + gRPC `Unavailable`/DNS
  failure toward `badAddress`; checkout error logs `could not charge the card`.
- **Distinguishing from a payment outage:** payment server-side `Charge` spans and rate
  should drop to ~0 *while payment stays healthy* (container up, flagd calls, no
  errors/restarts). A real outage would instead show payment errors/restarts, or
  connection refusals to the real payment address. The `badAddress` peer is the
  operational clue; the flag label is not admissible evidence.
- **Recovery:** Charge calls to the real payment address resume; error rate returns to
  baseline.
