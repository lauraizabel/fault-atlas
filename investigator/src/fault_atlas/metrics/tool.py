"""`query_metrics`: the function the agent loop will call when the model asks for it.

Nothing here talks to an LLM. The model only produces the *arguments* (a MetricsQuery);
this deterministic code produces the evidence. That split is what makes the agent
testable: the tool is plain code with plain tests, and the model's job is judged
separately (which queries it chose, what it concluded).
"""

from __future__ import annotations

from datetime import UTC, datetime

from fault_atlas.backends.base import MetricsBackend
from fault_atlas.metrics import aggregate as agg
from fault_atlas.metrics.contracts import (
    LATENCY_SIGNALS,
    MAX_SERIES,
    UNITS,
    GroupBy,
    MetricsQuery,
    MetricsResult,
    Point,
    Series,
    Signal,
)

TOP_FINITE_BUCKET_MS = 15000.0


def _round(v: float | None) -> float | None:
    # 4 significant digits: enough for diagnosis, and every digit costs model tokens.
    return None if v is None else float(f"{v:.4g}")


def _peak(values: list[float | None]) -> float:
    present = [v for v in values if v is not None]
    return max(present) if present else float("-inf")


def query_metrics(q: MetricsQuery, backend: MetricsBackend) -> MetricsResult:
    kind = "duration_buckets" if q.signal in LATENCY_SIGNALS else "calls"
    frame = backend.fetch(kind, q.start, q.end)
    selected = agg.select(frame.series, q)
    keys = [agg.LABEL[g] for g in q.group_by]
    n = frame.n

    match q.signal:
        case Signal.REQUEST_RATE:
            groups = agg.sum_by(selected, keys, n)
        case Signal.ERROR_RATE:
            errors = [s for s in selected if s.labels.get("status_code") == "STATUS_CODE_ERROR"]
            groups = agg.sum_by(errors, keys, n)
        case Signal.ERROR_RATIO:
            errors = [s for s in selected if s.labels.get("status_code") == "STATUS_CODE_ERROR"]
            groups = agg.ratio(agg.sum_by(errors, keys, n), agg.sum_by(selected, keys, n))
        case Signal.LATENCY_P50:
            groups = agg.quantile_by(selected, keys, n, 0.5)
        case Signal.LATENCY_P95:
            groups = agg.quantile_by(selected, keys, n, 0.95)

    groups = {k: v for k, v in groups.items() if any(x is not None for x in v)}
    ranked = sorted(groups.items(), key=lambda kv: _peak(kv[1]), reverse=True)

    times = [datetime.fromtimestamp(t, UTC) for t in frame.timestamps()]
    series = []
    for key, values in ranked[:MAX_SERIES]:
        labels = {g.value: (agg.STATUS.get(v, v) if g is GroupBy.STATUS else v) for g, v in zip(q.group_by, key, strict=True)}
        series.append(Series(labels=labels, points=[Point(t=t, v=_round(v)) for t, v in zip(times, values, strict=True)]))

    notes = []
    if not series:
        notes.append("No series matched. Check the service/operation names and span_kind.")
    if q.signal in LATENCY_SIGNALS and any(_peak(v) >= TOP_FINITE_BUCKET_MS for _, v in ranked):
        notes.append("Some values hit 15000 ms, the top finite bucket: the real latency is at least that, possibly much more.")

    return MetricsResult(
        query=q,
        unit=UNITS[q.signal],
        series=series,
        truncated=len(ranked) > MAX_SERIES,
        notes=notes,
    )
