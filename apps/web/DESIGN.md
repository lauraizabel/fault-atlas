# Fault Atlas — Web UI design

Status: all pages implemented: Overview, Playground, Investigations, Investigation
details, Benchmarks, Experiments and Settings (read-only). §3 describes the v1 layouts;
§0 lists the rules that changed them.

All numbers shown in the UI today are **sample replay data** (`src/lib/data/*`). The
project has not produced benchmark results yet (see the root README), so the UI marks
sample data explicitly with a `Sample data` badge instead of presenting it as measured.

---

## 0. Revision 2: less on screen (supersedes parts of §1–§3)

Feedback on v1: too technical, too much loose information, too many controls whose purpose
was unclear. The playground graph (a tree of services that animates as the agent works) is the strongest part and stays.

Rules now in force across every page:

- **One job per screen, one primary action.** Overview tells one story; Playground is "pick an incident, pick an investigator, watch".
- **Answer first, then reasoning.** The root cause is pinned above the steps once the run finishes.
- **Plain language by default, raw data on demand.** Each step has a narrated `say` sentence. Tool calls, raw results and evidence IDs sit behind *Details*. Logs, metrics and traces open in an evidence drawer only when an evidence ID is clicked.
- **No global filters without a job.** The top bar has a breadcrumb, the sample-data notice and search only. Environment, time window and replay/live mode were removed.
- **Graph-led AI feel.** While running, the canvas pans to the services under inspection, and the current step is typed out. No sparkles, glows or robot imagery.
- **Charts** use one categorical colour per investigator, fixed by entity (`STRATEGY_COLOR`), validated with the dataviz palette script for the dark surface (CVD-safe). Every chart has a legend, direct labels, hover tooltips and a table with the same numbers.
- Removed from Overview: KPI tiles, lab environment, strategy snapshot, scenario catalogue and experiment strip. Those belong to Benchmarks/Experiments once real data exists.

---

## 1. Visual direction

**One idea: an instrument, not a showcase.** The UI should read like a well-made
oscilloscope — quiet surfaces, precise type, colour only where it carries meaning.
The AI is one panel among several; it reports evidence the same way a trace view does.

| Aspect | Decision |
| --- | --- |
| Base | Dark only. Graphite with a faint cool cast (`oklch(0.135 0.004 265)`), never pure black. |
| Surfaces | Four steps: `surface-0` app bg → `surface-1` panels → `surface-2` rows/inputs → `surface-3` hover/selected. Panels are separated by a 1px hairline ring + soft drop shadow, not by heavy borders. |
| Accent | **Amber** (`--amber`) = focus: the primary action, the agent's current step, the service under inspection, the leading hypothesis. Used sparingly — one amber thing per region. |
| Secondary | **Cyan** (`--cyan`) = informational: tool calls, links, selection in charts, the "secondary" series. |
| Semantics | `ok` (green 158°), `warn` (yellow 92°), `crit` (red 24°). Always paired with a shape or label, never colour alone. |
| Type | Geist Sans for UI, Geist Mono for identifiers, numbers in tables, log lines and tool calls. Sizes: 11 (meta / labels, uppercase tracking), 12.5 (dense UI), 13–14 (body), 20–24 (page titles). Tabular numerals everywhere numbers align. |
| Density | Desktop-first, 1440 baseline. 4px grid; panel padding 16px; row height 32–36px. |
| Motion | 150–250ms ease-out for state; 350ms "rise" for newly revealed agent steps; dashed flow on edges with live traffic; soft pulse only on the single active element. Everything respects `prefers-reduced-motion`. |
| Avoid | Gradients-as-decoration, glow, neon, robot/brain imagery, sparkle icons for AI, glassmorphism, emoji. |

---

## 2. Information architecture

```
Fault Atlas
├── Overview                 /                      lab status, recent runs, scenarios, strategy snapshot
├── Playground               /playground            pick incident + strategy, run/replay, topology, agent trace
├── Investigations           /investigations        list of recorded runs
│   └── Investigation        /investigations/[id]   full report of one run
├── Benchmarks               /benchmarks            strategy comparison across scenarios
├── Experiments              /experiments           hypothesis → setup → findings → next steps
└── (secondary)
    ├── Scenarios            fault catalogue (paymentUnreachable, adHighCpu, …)
    ├── Runbooks             retrievable runbooks the agent may cite
    └── Settings             providers, budgets, data retention
```

Core objects and how they relate:

- **Scenario** — a reproducible fault definition (flag, variants, expected symptoms). Ground truth is private.
- **Incident** — one injected occurrence of a scenario with a UTC window and a symptom-only alert.
- **Strategy** — an investigator configuration (model, prompt version, tool set, budgets).
- **Run / Investigation** — one strategy applied to one incident: steps, tool calls, report, score.
- **Experiment** — a question answered by a set of runs (e.g. "does retrieval reduce hallucinated causes?").

Global context lives in the top bar: **environment** (lab, upstream revision, mode),
**time window** and **replay vs live** mode.

---

## 3. Page layouts

### Shell
```
┌──────────┬───────────────────────────────────────────────────────────────┐
│ Sidebar  │ Top bar: breadcrumb · env selector · window · Replay|Live · ⌘K │
│ 232px    ├───────────────────────────────────────────────────────────────┤
│ nav      │ Content                                                       │
│ ...      │                                                               │
│ lab      │                                                               │
│ status   │                                                               │
└──────────┴───────────────────────────────────────────────────────────────┘
```

### Overview
- Page header: title, one-line purpose, primary action *Open playground*.
- KPI row (4): runs recorded, root-cause accuracy, median time to diagnosis, mean cost / run — each with a sparkline and delta.
- Two columns (8/4): **Recent investigations** table | **Lab environment** card (services health summary, revision, last baseline).
- Two columns (7/5): **Strategy snapshot** (horizontal bars: accuracy vs cost) | **Scenario catalogue**.
- Footer strip: active experiments.

### Playground (3 regions)
```
┌ Toolbar: Incident ▾ · Strategy ▾ · [Run] [Replay] · speed · progress scrubber ┐
├──────────────────────────────────────────────┬─────────────────────────────────┤
│ Health strip: frontend · checkout · payment… │ Investigation panel  (400px)    │
│ ┌──────────────────────────────────────────┐ │  status · strategy              │
│ │ Topology (React Flow)                    │ │  step 1  thought                │
│ │   inspected node = amber ring            │ │  step 2  tool call → result     │
│ │   failing edge = crit dashed             │ │  …                              │
│ └──────────────────────────────────────────┘ │  Root cause card                │
│ Tabs: Logs · Metrics · Traces · Deploys · Runbooks │  tokens · cost · latency  │
└──────────────────────────────────────────────┴─────────────────────────────────┘
```
Selecting a step highlights the services it touched; selecting a node filters the
telemetry tabs to that service.

### Investigation details
- Header: run id, incident, strategy, outcome chip (correct / partial / wrong / abstained), share/export.
- Summary row: incident summary · root cause statement · confidence meter.
- Left (8): investigation timeline (vertical, time-stamped), tool-call sequence (table: tool, args, duration, tokens, evidence id), evidence used (cards linking to log/trace/metric).
- Right (4): ranked hypotheses, remediation suggestions (marked as suggestions), cost & performance metrics, scoring vs ground truth (revealed after completion).

### Benchmarks
- Filter bar: scenario multi-select, model, prompt version, date range; sort by metric.
- Summary cards: accuracy, p50 latency, mean cost, hallucination rate — per selected strategy, with spread.
- Charts: grouped bars accuracy by scenario × strategy; scatter cost vs accuracy (Pareto); latency distribution (box/strip).
- Table: strategy rows, sortable columns, sample size `n` always visible.

### Experiments
- Grid of experiment cards: id, title, status (planned / running / concluded), hypothesis.
- Card expands (or detail route) into four sections: **Hypothesis · Setup · Findings · Next steps**, with linked runs.

---

## 4. Component list

**Shell** — `AppSidebar`, `SidebarNavItem`, `TopBar`, `EnvironmentSwitcher`, `ModeToggle`, `CommandHint`.

**Primitives** (`components/primitives`) — `Panel` / `PanelHeader`, `Stat`, `StatusDot`,
`HealthBadge`, `Sparkline`, `Meter`, `Kbd`, `SampleBadge`, `MonoId`, `SegmentedControl`.

**Overview** — `KpiCard`, `RecentInvestigationsTable`, `LabEnvironmentCard`,
`StrategySnapshot`, `ScenarioList`, `ExperimentStrip`.

**Playground** — `PlaygroundToolbar`, `ReplayScrubber`, `ServiceHealthStrip`,
`TopologyGraph`, `ServiceNode`, `DependencyEdge`, `TelemetryTabs` (`LogsView`,
`MetricsView`, `TracesView` waterfall, `DeploymentsView`, `RunbooksView`),
`InvestigationPanel`, `ReasoningStep`, `ToolCallBlock`, `RootCauseCard`, `RunMetrics`.

**Shared data / hooks** — `lib/data/*` (typed sample fixtures mirroring the planned
run-artifact schema), `useReplay` (step clock with play / pause / speed / seek),
`useLiveJitter` (client-only small metric drift so health readouts feel live).

**shadcn/ui used** — Button, Badge, Tabs, Select, Tooltip, Separator, ScrollArea, DropdownMenu, Progress.
