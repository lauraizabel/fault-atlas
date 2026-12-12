# Investigator

The Python side of Fault Atlas. So far it holds one agent tool, `query_metrics`, and the
backends it reads from. No LLM is called yet.

## Setup and checks

```bash
cd investigator
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'

.venv/bin/pytest -q          # tests; the live ones are skipped if the lab is down
.venv/bin/ruff check .       # lint            (like eslint)
.venv/bin/ruff format .      # formatting      (like prettier)
.venv/bin/pyright            # type checking   (like tsc --noEmit)
```

## Snapshots

Every experiment run records one automatically: `experiments/run-001.sh` writes
`captures/runs/<run-id>/snapshot/` at the end (a `--dry-run` records the last 5 minutes,
which doubles as a no-fault control). That folder is the only part of a run meant for
the agent. `ground_truth.jsonl`, `manifest.json` and the raw `capture/` beside it are
private. Snapshots are gitignored, and must be reviewed for host data before being
published.

To record one by hand while Prometheus still holds the window:

```bash
.venv/bin/python -m fault_atlas.backends.snapshot record \
  --start 2026-11-30T01:55:20Z --end 2026-11-30T02:25:23Z --out ../captures/snapshots/NAME
```

## How a query flows

```
model ── JSON args ──▶ MetricsQuery (validated)            metrics/contracts.py
                            │
                            ▼
                      query_metrics()                      metrics/tool.py
                            │  backend.fetch(kind, start, end)
              ┌─────────────┴─────────────┐
              ▼                           ▼
        LiveBackend                 SnapshotBackend        backends/
     (local Prometheus)          (recorded JSON files)
              └─────────────┬─────────────┘
                            ▼
                Frame: series on a TimeGrid                backends/base.py
                            │
                            ▼
     keep_matching → sum_by_labels / histogram_quantile    metrics/aggregate.py
                            │
                            ▼
     present: ≤30 averaged values + exact summary ──▶ model   metrics/presentation.py
```

The model only chooses arguments. Everything after that is deterministic code with
ordinary tests. Both backends return the same raw frames, and all the math lives in
`aggregate.py`, so live and snapshot results cannot drift apart.

## Python for TypeScript / C# readers

| Python here | Closest TS / C# idea |
| --- | --- |
| `class MetricsQuery(BaseModel)` (Pydantic) | zod schema + inferred type; C# `record` with validation attributes |
| `Field(description=...)` | JSDoc on a field, except here it is sent to the model as the tool schema |
| `@model_validator` | zod `.refine()`; C# `IValidatableObject` |
| `class MetricsBackend(Protocol)` | TS `interface` (structural: no `implements` needed) |
| `@dataclass(frozen=True)` | a `readonly` object type; C# `record struct` |
| `StrEnum` | string enum / union of string literals |
| `float \| None` | `number \| null` |
| `[f(x) for x in xs if ok(x)]` | `xs.filter(ok).map(f)` |
| `match signal: case ...` | `switch` |
| `dict.setdefault(key, [])` | `map.get(key) ?? map.set(key, []).get(key)` |
| `__init__.py` | marks a folder as a package, a bit like `index.ts` |
| pytest fixture `def test_x(snapshot):` | dependency injection by parameter name; fixtures live in `conftest.py` |
| `_name` (leading underscore) | `private` by convention (not enforced) |
