# Experiment 001 — Checkout → payment dependency (`paymentUnreachable`)

**Status:** reproduced twice. **Run 2 (`run-20261130T015520Z-756e81`, §6) is the
reference case**: clean baseline, clear fault signature, business-level recovery. Run 1
(§4) is kept as a confounded example: its baseline was degraded by checkout memory
thrash, diagnosed in §5.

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

## 3. Fault run procedure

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
- **Expected symptoms (pre-run prediction; see §4.3 for what was actually observed —
  `badAddress` was not visible and checkout logged no charge error):**
  `/api/checkout` failures at the frontend; checkout `PaymentService/Charge` client
  spans with error + gRPC `Unavailable`/DNS failure toward `badAddress`; checkout error
  logs `could not charge the card`.
- **Distinguishing from a payment outage:** payment server-side `Charge` spans and rate
  should drop to ~0 *while payment stays healthy* (container up, flagd calls, no
  errors/restarts). A real outage would instead show payment errors/restarts, or
  connection refusals to the real payment address. The flag label is not admissible
  evidence.
- **Recovery:** Charge calls to the real payment address resume; error rate returns to
  baseline.

## 4. Results — run `run-20261129T221018Z-bd18ce` (observed)

### 4.1 Timeline (from the private `ground_truth.jsonl`, UTC)

| Event | Time |
| --- | --- |
| Baseline start | 22:10:19 |
| Flag change requested / confirmed by flagd over OFREP | 22:20:19 / 22:20:25 |
| Flag restored (normal path) and confirmed `off` | 22:30:34 |
| Recovery end / capture / `verify` passed | 22:40:34 / 22:40:38 |

Controller exit code 0. The flag file matches the pinned revision after the run.

### 4.2 Metrics by phase

These are means of `rate(...[2m])` sampled every 30 s from the captured Prometheus ranges.
The fault and recovery windows exclude their first 2 minutes so that each rate window
covers only one phase.

| Series (span metrics) | Baseline | Fault | Recovery |
| --- | --- | --- | --- |
| checkout → `PaymentService/Charge`, status UNSET (success) /s | 0.043 | **0** | 0.043 |
| checkout → `PaymentService/Charge`, status ERROR /s | 0 | **0.031** | 0.001 |
| payment server `Charge` /s | 0.043 | **0** | 0.043 |
| checkout server `PlaceOrder` ERROR /s | 0 | **0.029** | 0.001 |
| frontend server `POST /api/checkout` ERROR /s | 0 | **0.042** | 0 |
| frontend-proxy server ERROR /s | 0.006 | 0.029 | 0.033 |
| checkout server p50 (ms) | 4479 | 13571 | 15000 (top bucket) |
| frontend / product-catalog server p50 (ms) | 2.5 / 1.5 | 2.3 / 1.4 | 2.2 / 1.4 |

### 4.3 Fault evidence: checkout→payment communication failure, not a payment outage

- **Client-side failure in checkout traces.** In the fault window, `oteldemo.PaymentService/Charge`
  client spans carry `rpc.response.status_code=UNAVAILABLE`, `otel.status_code=ERROR` and
  `otel.status_description=name resolver error: produced zero addresses`. Examples:
  span `e676ec74001b6c10` at 22:22:17Z (1638 ms) and `9fadadf1c2c90f39` at 22:23:32Z
  (4317 ms). They have no `server.address`; healthy `Charge` spans carry the payment
  container IP.
- **Errors propagate upward.** There were 17 frontend logs with severity 17 reading `Checkout failed to place order`
  in the fault window. Their `exception.message` is
  `13 INTERNAL: failed to charge card: could not charge the card: rpc error: code = Unavailable desc = name resolver error: produced zero addresses`.
  Checkout itself logged **no** error for the failed charge. Its only warning in the window
  was an email timeout.
- **Payment was idle, not failing.** Payment's last logs before the fault were at 22:20:19
  (`Charge request received.` / `Transaction complete.`). It logged nothing for the rest
  of the fault window and had zero server `Charge` spans, no errors and no restarts.
  Logs resumed in recovery (46 / 12 / 42 payment logs per phase; all 12 in the fault
  phase are from before 22:20:25).
- **Correction to the plan.** The literal `badAddress` string does **not** appear in any
  captured trace, log or metric. The admissible evidence is "DNS/name resolution failure
  on checkout's payment client, while payment is healthy and receives no traffic". The exact
  misconfigured address cannot be observed, so the evaluator should accept "checkout
  cannot resolve or reach its payment dependency" and must not require the name.
- **Label leakage confirmed.** In the 40 captured checkout traces, 15 `PlaceOrder` spans
  carry the `feature_flag.evaluation` event `paymentUnreachable=on` (25 carry `off`).
  The blind transformation must remove these events.

### 4.4 Confounders and limitations (observed)

1. **Checkout degraded before the fault, cause unexplained.** The p50 of checkout's own
   client spans rose from about 1 ms to seconds starting around 22:13–22:15, before the fault.
   This includes `CartService/GetCart`, `CurrencyService/Convert` and `PlaceOrder`, which went
   from 30 ms to 3.5–7.5 s. The servers it calls stayed fast: email server p50 was about 3 ms
   while checkout logged `context deadline exceeded` calling email. So the slowness is inside
   the checkout process.
   - Ruled out: CPU throttling (`nr_throttled 0`, no cgroup CPU pressure) and the
     product-catalog-style memory overrun. Checkout memory stayed flat at about 13.8 MB
     against `GOMEMLIMIT=16MiB` from 22:00, when latency was still fine.
   - Still open: checkout running close to its tight memory limit (GC goal about 4.2 MB),
     host load (load average about 10 with a browser and Docker Desktop on the same machine),
     and other causes.
2. **The fault leaks resources that remain after restore.** `main.go:577` creates a new
   gRPC client for every charge while the flag is on and never closes it. Checkout goroutines
   were flat at 75 until 22:20, then reached 103 (22:25), 134 (22:30) and 143–147 after the
   restore (22:35–22:40). Recovery is complete at the business level, since `Charge` success
   and checkout errors are back to baseline. It is **not** complete at the resource level:
   goroutines stayed high, latency got worse and proxy errors stayed above baseline.
   A recovery check therefore has to look beyond error rates, and a clean repeat needs a
   checkout restart.
3. Jaeger capture is a sample (limit 200 per service; 40 checkout and 26 payment traces
   returned). Metric resolution is 60 s.
4. A single run at the upstream 5-user load: about 20 failed orders in the fault window.

### 4.5 Implications for Phase 1 tools

- The tools need to expose span **status description** and **span events**, after removing
  `feature_flag.*`, plus log `exception.message`. Status codes alone do not separate a DNS
  failure from a server error.
- "Dependency receives zero calls" is key evidence, so the metrics tools must make absence
  of traffic visible: return explicit zero or no-data, never drop the series.
- Resource signals such as `go_goroutine_count` and latency per span name are needed to
  detect leaks and incomplete recovery.

## 5. Diagnosis of the checkout degradation and a clean baseline (observed)

### 5.1 What happened after the run

- The host rebooted around 01:16Z on 2026-11-30. All containers came back by themselves
  because of the upstream `restart: unless-stopped` policy. The lab keeps running after a
  reboot unless you run `infra/demo.sh stop` or `down`.
- The kernel killed checkout once at 2026-11-30T01:23:08Z:
  `Memory cgroup out of memory: Killed process … (checkout)`, `CONSTRAINT_MEMCG`.
  `docker inspect` showed `OOMKilled=false`, because that flag resets when the container
  restarts. Check `journalctl -k` for OOM history.
- **Retracted hypothesis.** After the reboot, checkout had 77 goroutines because the
  process had restarted. They did not drop because of a gRPC idle cleanup, as I had
  suggested.

### 5.2 Hypotheses tested

| Hypothesis | Evidence | Verdict |
| --- | --- | --- |
| CPU throttling | cgroup `cpu.stat nr_throttled 0`, no cgroup CPU PSI | Rejected |
| Go GC thrash (like product-catalog) | `go_memory_used_bytes` flat at ~13.8 MB < 16 MiB limit, including 22:00 when latency was fine | Rejected |
| Container memory limit thrash | cgroup at 19/20 MiB, of which **10.9 MiB were file pages** (the binary) and 8 MiB anon. `memory.events max=9067` in ~11 min. Memory PSI `full` 3.8–5.6%. OOM kill at 01:23Z | **Supported** |

Mechanism (the standard interpretation of these counters, not proven step by step): at
its limit, the kernel reclaims the container's file-backed pages, including its own
executable. Those pages are faulted back in from disk. The process stalls, so its client
spans and timeouts get slower while the dependencies stay fast. This adds host I/O
pressure (I/O PSI `full` avg60 was ~46% at 01:27Z). It explains why latency rose inside
checkout before the fault in §4.4(1).

The same audit (`infra/pressure.sh`, added for this) also flagged flagd (74/75 MiB, 5474
limit hits, PSI 1.5%, on the checkout path) and grafana (174/175 MiB, 183,670 hits, PSI
5.2%).

### 5.3 Change and result

Change in `infra/compose.fault-atlas.yaml`: container memory limits only. checkout
20M → 64M (GOMEMLIMIT unchanged at 16MiB), flagd 75M → 128M, grafana 175M → 256M.
The three services were recreated at 2026-11-30T01:31:53Z.

Measured at 01:42:01Z (10 min later, `[5m]` windows):

| Metric | Before (01:27Z) | After (01:42Z) |
| --- | --- | --- |
| checkout `PlaceOrder` p50 | 721 ms | **30 ms** (p95 48 ms) |
| checkout client spans p50 (cart, catalog, currency, payment) | seconds (§4.4) | ~1 ms |
| checkout / flagd limit hits; memory PSI full | 9067 / 5474; 3.8% / 1.5% | **0 / 0; 0% / 0%** |
| checkout goroutines | — | 75 |
| Server errors (frontend-proxy, frontend, checkout, payment, flagd) | — | 0 |
| `Charge` calls `increase[5m]` (checkout / payment) | — | 13.75 / 16.25 |
| Host load average (1 min); I/O PSI full avg60 | 16.3; ~46% | 2.1; 1.9% |
| OOM kills since recreate | — | 0 |

The latency figures match the 22:07Z baseline (§2.5). Remaining: grafana still hits its
new limit (245/256 MiB, 6825 hits) with PSI 0. It is off the request path and accepted.
quote (32/40 MiB, PSI 0) is also unchanged.

### 5.4 Lessons for the experiment harness

- The preflight should include `infra/pressure.sh --fail-psi <threshold>`, so a run does
  not start on a thrashing lab.
- After restoring the fault, check that recovery is complete for resources
  (goroutines, cgroup pressure, latency per span name) as well as for error rate.
- A clean repeat of the fault run starts from this baseline.

## 6. Run 2 — clean repeat `run-20261130T015520Z-756e81` (observed, reference case)

Preflight passed, including the new memory-pressure check. Controller exit code 0. The
flag file matched the pinned revision afterwards.

| Event (UTC, 2026-11-30) | Time |
| --- | --- |
| Baseline start | 01:55:20 |
| Flag requested / confirmed `on` over OFREP | 02:05:20 / 02:05:22 |
| Restored, confirmed `off` | 02:15:23 |
| Recovery end / capture / verify | 02:25:23 / 02:25:25 |

### 6.1 Metrics by phase

Means of `rate(...[2m])` at a 30 s step. The fault and recovery windows exclude their
first 2 minutes.

| Series | Baseline | Fault | Recovery |
| --- | --- | --- | --- |
| checkout → `Charge` success /s | 0.056 | **0** | 0.052 |
| checkout → `Charge` ERROR /s | 0 | **0.035** | 0 |
| payment server `Charge` /s | 0.054 | **0** | 0.052 |
| checkout `PlaceOrder` ERROR /s | 0 | **0.035** | 0 |
| frontend `POST /api/checkout` ERROR /s (see 6.3) | 0 | 0.075 | 0 |
| frontend-proxy server ERROR /s | 0 | 0.035 | 0 |
| checkout server p50 (ms) | 30 | 3029 | 30 |
| frontend / product-catalog / payment p50 (ms) | 2.2 / 1.5 / 1.0 | 2.1 / 1.4 / n/a | 2.0 / 1.4 / 1.1 |

### 6.2 Evidence (same pattern as run 1, without the confounder)

- 48 checkout traces captured. Of the checkout-side `Charge` client spans, 29 were OK and
  19 were `UNAVAILABLE | name resolver error: produced zero addresses`.
- Payment logs per phase: baseline 58, **fault 0**, recovery 58. Its server `Charge`
  rate dropped to zero, with no errors and no OOM kills. Payment was idle, not failing.
- There were 21 frontend `Checkout failed to place order` logs, all inside the fault
  window. Their exception chain is the same as in §4.3.
- Flag-label leakage: 19 `PlaceOrder` spans carry `paymentUnreachable=on`, matching the
  19 failed charges exactly. `badAddress` appears nowhere (0 matches in traces and logs).
- The checkout p50 rise to about 3 s comes from the failing `Charge` calls themselves.
  Those spans took from 14 ms to several seconds in run 1. It is not a second cause.

### 6.3 Data-quality findings for Phase 1

- **Duplicate server spans in the frontend.** Every checkout trace has exactly 2
  `POST /api/checkout` server spans, from two instrumentation layers. Frontend span-metric
  counts are therefore about 2× the request count (0.075 vs 0.035 errors/s). Tools must
  count requests at one layer, such as the checkout `PlaceOrder` server spans or proxy
  access logs.
- **Log volume.** The frontend emitted 6432 `API request completed` logs in 30 min, out of
  6880 for checkout+payment+frontend. Run 1 captured only 387 logs for these services,
  for reasons not investigated. `capture.sh` now paginates with the OpenSearch scroll API
  and checks the count against the reported total. The run 2 logs were re-captured
  (6880/6880). Agent log tools will need filtering and limits by design.

### 6.4 Resource recovery is incomplete (observed)

Checkout goroutines: 75–77 in the baseline, then 81 → 93 → 115 → 129 → 157 during the
fault, then **157–163 for the whole recovery window**. They did not drop. With the 64 MiB
limit, memory stayed at 16–17 MiB with PSI 0, so the leak had no latency effect in this
run. It persists until checkout is restarted.

Ground truth for this case: the cause is checkout's payment client being misconfigured
or unable to resolve. Business recovery was complete after restore. A resource residue
(leaked gRPC clients and goroutines in checkout) remains.
