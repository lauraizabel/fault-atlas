# Fault Atlas

> An experimental AI engineering lab for evidence-based incident investigation in distributed systems.

**Status:** Early development — this README describes the intended design and roadmap, not completed features or measured results.

## Overview

Fault Atlas explores how reliably an LLM-powered agent can investigate incidents using real operational telemetry. It uses the [OpenTelemetry Astronomy Shop](https://github.com/open-telemetry/opentelemetry-demo) as an isolated, instrumented distributed system, with synthetic traffic and controlled fault injection.

Rather than providing an LLM with a preassembled incident summary, the project will let an investigator retrieve metrics, logs and traces through bounded, read-only tools. Its hypotheses will be evaluated against independently recorded fault ground truth and observable evidence.

The goal is to study agent design, context engineering, reliability, evaluation and operational cost — not to build a production on-call replacement.

## Architecture (planned)

```mermaid
flowchart LR
    C[Experiment controller] -->|Controlled fault| D[OpenTelemetry Demo]
    D --> T[OpenTelemetry Collector]
    T --> M[Prometheus]
    T --> J[Jaeger]
    T --> L[OpenSearch]
    C -->|Symptom-only alert| A[Investigation harness]
    M --> R[Read-only telemetry adapters]
    J --> R
    L --> R
    A <--> R
    A <--> P[LLM provider]
    A --> S[Run artifacts and evidence]
    C --> G[Private ground truth]
    G --> E[Evaluation engine]
    S --> E
    S --> W[Interactive dashboard / replay]
    E --> W
```

The experiment controller and evaluator may access the injected fault label; the investigator must not. The investigator sees a neutral incident identifier, symptom-only alert, a time window and observable telemetry. Fault flags, experiment metadata, private files and evaluator outputs are not available as agent tools. Telemetry that directly exposes injected flag labels must be identified and excluded from blind evaluations, while preserving legitimate operational symptoms.

## Planned capabilities

- Reproducible incident scenarios using the demo's feature flags and generated traffic.
- Read-only telemetry tools for service discovery, metrics, trace search and log search.
- A small custom agent harness with structured tool inputs and outputs, execution budgets, timeouts, duplicate-call detection and explicit stopping conditions.
- Structured incident reports containing ranked hypotheses, evidence references, uncertainty and suggested next checks.
- Evaluation against known injected causes, with separate checks for evidence validity, diagnosis quality, abstention, tool usage, latency and cost.
- An interactive public playground for replaying recorded investigations and inspecting service topology, telemetry and tool calls.

## Initial experiment

Start with `paymentUnreachable`, subject to availability in the pinned upstream revision. Establish a healthy baseline, introduce the fault in the isolated demo, collect the resulting telemetry and restore the original flag configuration. The initial alert should only describe the observed checkout failure. Compare a simple baseline model receiving a bounded telemetry snapshot with a tool-enabled investigator that retrieves evidence on demand.

The injected misconfiguration and its symptoms are different concepts: a failing checkout-to-payment call does not by itself prove that the payment service is down. The evaluator should accept appropriate uncertainty when the precise cause is not observable.

| Candidate scenario | Investigation focus |
| --- | --- |
| `paymentUnreachable` | Dependency errors and trace correlation |
| `paymentFailure` | Service errors and user impact |
| `recommendationCacheFailure` | Memory growth and service degradation |
| `adHighCpu` | Resource saturation |
| `kafkaQueueProblems` | Consumer lag (requires full deployment) |
| `productCatalogLockContention` | Database contention and latency |

Verify flag names, variants, service labels and availability in the selected upstream revision before using any scenario. Use one active fault at a time initially, record UTC windows and restore the system after each run. Include healthy/no-fault controls and repeat runs with varied traffic or fault severity when feasible.

## Proposed technology stack

| Component | Technology |
| --- | --- |
| Test environment | OpenTelemetry Demo, Docker Compose |
| Telemetry | Prometheus, Jaeger, OpenSearch |
| Investigator / API | Python, FastAPI, Pydantic |
| Model integration | Anthropic SDK behind a small provider interface |
| Agent orchestration | Custom Python tool-calling loop |
| Web playground | Next.js, TypeScript, React Flow |
| Run storage (initial) | Local JSON / JSONL artifacts |
| Tests and evaluation | pytest, deterministic checks and labeled cases |
| CI | GitHub Actions |

Additional persistence, retrieval, orchestration frameworks and LLM observability integrations will be introduced only when an experiment requires them.

## Local setup

### 1. Start the upstream environment

Install Git, Docker with Compose v2, and Make. Keep the upstream demo in a separate directory from Fault Atlas, or use a pinned Git submodule later.

```bash
git clone https://github.com/open-telemetry/opentelemetry-demo.git
cd opentelemetry-demo
# Record the commit used; future experiments should check out that exact revision.
git rev-parse HEAD
make start-minimal
```

This is the currently documented minimal deployment with observability; the full deployment (`make start`) is needed for Kafka scenarios. Commands and ports may differ by upstream revision. See the [official Docker deployment guide](https://opentelemetry.io/docs/demo/docker-deployment/). Keep the demo private/local; if ports are published, bind them to loopback or restrict them with a firewall.

Default upstream UI addresses (verify against your checkout):

- Store: http://localhost:8080/
- Fault flags: http://localhost:8080/feature/
- Grafana: http://localhost:8080/grafana/
- Jaeger: http://localhost:8080/jaeger/ui/
- Load generator: http://localhost:8080/loadgen/

### 2. Fault Atlas implementation

The application-specific setup commands will be added once the first integration is implemented and verified. Provider credentials will be loaded from local environment variables; no API keys, raw secrets or private telemetry should be committed.

## Repository layout (proposed)

```text
fault-atlas/
├── apps/
│   ├── api/                   # Investigation API and custom harness
│   └── web/                   # Topology, evidence and replay UI
├── experiments/
│   ├── scenarios/             # Experiment definitions / private labels
│   └── baselines/             # Controlled experiment configurations
├── evaluations/               # Scorers, cases and reports
├── infra/                     # Pinned demo integration and setup scripts
├── artifacts/                 # Sanitized run exports and replay samples
├── docs/
│   ├── architecture/          # ADRs and system diagrams
│   └── experiments/          # Hypotheses, methods and results
├── .env.example
└── README.md
```

Keep ground truth separate from agent inputs and public live investigation responses. Publish only sanitized artifacts; a replay may reveal the expected cause after the investigation completes.

## Evaluation methodology

For each experiment record the upstream revision, incident time window, fault settings, load configuration, model/version, prompt version, tool schema version, budgets and run ID. Capture baseline and incident telemetry, and repeat across multiple runs. Compare approaches on the same recorded evidence window and report relevant differences in available context or cost. Do not count an unsupported correct guess as a fully successful investigation.

| Metric | Measurement |
| --- | --- |
| Root-cause accuracy | Match to a predefined acceptable causal explanation; report sample size |
| Evidence validity | Referenced evidence IDs exist and belong to the run and time window |
| Evidence support | Human review or a calibrated rubric checks whether citations support claims |
| Abstention | Correct handling of healthy, ambiguous and insufficient-evidence cases |
| Efficiency | Tool calls, duplicate calls, input/output tokens, duration and estimated cost |

No benchmark results are available yet. Publish raw sanitized outputs, scoring rules, failure cases and aggregate metrics when experiments have actually been run.

## Roadmap

- [ ] Phase 0 — Pin the upstream demo, verify healthy telemetry and manually reproduce one reversible incident.
- [ ] Phase 1 — Build a narrow telemetry adapter and a CLI capture of one real incident.
- [ ] Phase 2 — Implement a baseline and a bounded single-agent tool loop with structured reports.
- [ ] Phase 3 — Add repeatable experiments, ground-truth separation and evaluation tests.
- [ ] Phase 4 — Build the public dashboard with recorded investigation replay and benchmark views.
- [ ] Phase 5 — Explore context optimization, runbook retrieval, provider comparison and agent failure modes as separate measured experiments.

## Public playground

The intended public deployment will replay sanitized, previously recorded real lab investigations by default. A separately protected live mode may be added later, with authentication, rate limits and cost budgets. Fault injection, administrative endpoints, raw telemetry backends and model credentials will remain private. This avoids running the entire demo for every visitor or paying for unbounded model calls.

## Safety and limitations

This project is for isolated synthetic workloads only. The investigator cannot modify infrastructure, run arbitrary commands, toggle faults or query arbitrary external URLs. Telemetry is untrusted data: redact sensitive fields, restrict tool queries and treat log content as evidence, not instructions. Findings are hypotheses, not verified causal proof or automatic remediation decisions. Results from this lab do not establish production readiness or generalization to other systems.

## Acknowledgments and licensing

Fault Atlas is an independent project built on the [OpenTelemetry Demo](https://github.com/open-telemetry/opentelemetry-demo), maintained by the OpenTelemetry community. The upstream project is licensed under Apache-2.0. This project is not affiliated with or endorsed by OpenTelemetry.

Apache-2.0 is the proposed license for original Fault Atlas code; add the corresponding LICENSE file before publishing, and preserve applicable upstream license and attribution notices for any copied or modified upstream code.
