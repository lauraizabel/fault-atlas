# ADR 0001 — Public playground: a live agent over recorded incidents

**Status:** accepted, 2026-11-29. Implementation is planned for Phase 4. Nothing is
built yet.

## Context

Fault Atlas will be shared publicly (LinkedIn). The lab is the OpenTelemetry Demo
in minimal mode: 25 containers, about 7 GiB of RAM, feature-flag fault injection. In
experiment 001, a fault window took 10 minutes, and a fault left side effects after it
was restored (leaked goroutines in checkout).

The goal for visitors is: *"I watched an agent investigate a real incident and get it
right, or wrong, with evidence."*

## Options considered

| Option | Visitor experience | Cost / risk | Notes |
| --- | --- | --- | --- |
| Passive replay only | Same result every time; feels like a video | None | Judged too weak. |
| Live agent over recorded incident telemetry | Real LLM investigation run on demand; different each run; compared with ground truth at the end | Two small services; token cost bounded by budgets | **Chosen.** |
| Whole lab in the cloud, visitor-triggered faults | Waiting about 10 min for signal; visitors interfere with each other | Expensive, abusable, fragile (faults leave residue) | Rejected. |
| Own small synthetic system | Visitor could trigger faults | Cheap | Rejected as the main lab: a system written to be diagnosed by its own agent weakens the evaluation. It may come later as a separate, clearly labelled experiment. |

## Decision

- The public site runs the **real agent on demand** against **frozen telemetry snapshots**
  of incidents recorded in the private lab. A replay of earlier runs is the fallback
  when the budget is exhausted.
- Agent tools depend on a backend interface with two implementations: `LiveBackend`
  (Prometheus / Jaeger / OpenSearch in the local lab) and `SnapshotBackend` (recorded,
  sanitized incident data). The tool contracts are identical for both.
- The full lab stays local and reproducible (`infra/demo.sh`, `experiments/run-*.sh`),
  for anyone who wants to run everything.

## Consequences

- Phase 1 tools must be built against the backend interface from the start, and the
  snapshot format must be designed there too.
- Evaluation is reproducible: different agents and prompts investigate the same data.
  pytest can run without Docker.
- A public run must not reveal the ground truth before the investigation ends. Snapshots
  must be sanitized: blind-mode transformation, host metadata and synthetic user data.
- Public cost controls are required: per-run tool-call and token limits, per-visitor rate
  limit, daily spending cap, and the model key held server-side only.
- Fault control, raw backends and private ground truth are never deployed.
- Hosting is not decided yet. Railway is a candidate pending confirmation, and any paid
  resource needs explicit approval.
