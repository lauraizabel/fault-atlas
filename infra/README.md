# Local demo environment

Isolated OpenTelemetry Demo (minimal mode) pinned to the revision in
[`upstream.md`](upstream.md). Everything goes through [`demo.sh`](demo.sh), which wraps
`docker compose` with the upstream files, our env pin and our isolation override.

## Requirements

- Git, Docker Engine with Compose >= 2.24 (`!reset` support), `jq`, Bash.
- ~7 GiB RAM for containers (sum of upstream memory limits), plus image pulls of
  several GB on first run. Free host ports on loopback: 8080, 9090, 9200, 16686.
- Uses Docker context `default` (native engine) unless `DOCKER_CONTEXT` is set. The
  context is set per command; your global `docker context` is not changed.

## Procedure

```bash
infra/demo.sh fetch         # clone tag 3.1.0 into ~/src/opentelemetry-demo and verify
infra/demo.sh check-ports   # render config, fail on any non-loopback port
infra/demo.sh pull          # pull pinned images
infra/demo.sh up            # verify + check-ports + start
infra/demo.sh ps
infra/pressure.sh           # per-container cgroup memory pressure / OOM kills
infra/demo.sh stop          # stop, keep telemetry volumes
infra/demo.sh down          # remove containers, network and volumes (telemetry lost)
```

Upstream uses `restart: unless-stopped`: after a host reboot the stack starts again by
itself unless it was stopped with `stop`/`down`.

`down` is scoped to the `fault-atlas-demo` Compose project; it does not touch other
containers on the engine. Export any captures **before** `down`.

## Access (loopback only)

| What | URL |
| --- | --- |
| Store | http://127.0.0.1:8080/ |
| Flag UI | http://127.0.0.1:8080/feature |
| Jaeger UI | http://127.0.0.1:8080/jaeger/ui/ |
| Grafana | http://127.0.0.1:8080/grafana/ |
| Load generator | http://127.0.0.1:8080/loadgen/ |
| Prometheus API | http://127.0.0.1:9090/ |
| Jaeger query | http://127.0.0.1:16686/ |
| OpenSearch | http://127.0.0.1:9200/ |

**Future investigator access.** A host-based investigator reads Prometheus, Jaeger and
OpenSearch through the loopback ports above. A container-based one should instead join
the `fault-atlas-demo_default` network and use `prometheus:9090`, `jaeger:16686`,
`opensearch:9200`, with no extra published ports. Either way the investigator must
**not** get the flag UI (`/feature`), `flagd`, or the Docker socket; enforcing that is a
Phase 1 tool-layer concern, since loopback binding protects against the network, not
against other local processes.

## Status

- [x] Pin, override and script written; config rendering validated (see below).
- [x] Demo started 2026-11-29T21:48Z; metric, trace and log retrieved from all three
      backends (see `docs/experiments/001-payment-dependency.md` §2).
- [x] Healthy baseline at 22:07Z after raising product-catalog memory (deviation
      documented in `compose.fault-atlas.yaml` and the experiment doc §2.5).
- [x] Fault controller (`experiments/run-001.sh`, `infra/flag.sh`) dry-run tested.
- [ ] Experiment 001 fault run — **pending approval**.

`infra/flag.sh get|set|restore` changes flags by editing the bind-mounted flag file
and confirms the result over OFREP from inside the Compose network. It is experiment
control: the investigator must never be given it.

Note: upstream sets `container_name` for every service, so containers are named `cart`,
`checkout`, … regardless of the Compose project. Another stack using the same names on
this engine would conflict.
