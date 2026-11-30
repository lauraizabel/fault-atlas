"""`query_metrics`: the function the agent loop will call when the model asks for it.

No LLM is involved here. The model only produces the *arguments* (a MetricsQuery);
this deterministic code produces the evidence. That split is what makes the agent
testable: the tool is ordinary code with ordinary tests, and the model is judged
separately (which queries it chose, and what it concluded).

The pipeline, one step per function:

    fetch frame -> keep matching series -> compute signal -> rank and limit -> format
"""

from datetime import UTC, datetime

from fault_atlas.backends.base import AlignedSeries, FrameKind, MetricsBackend, TimeGrid
from fault_atlas.metrics.aggregate import (
    error_ratio,
    keep_errors,
    keep_matching,
    quantile_by_labels,
    sum_by_labels,
)
from fault_atlas.metrics.contracts import (
    LATENCY_SIGNALS,
    MAX_SERIES,
    UNITS,
    MetricsQuery,
    MetricsResult,
    Point,
    Series,
    Signal,
)
from fault_atlas.metrics.vocabulary import PROMETHEUS_LABEL, to_public_labels

TOP_FINITE_BUCKET_MS = 15000.0
SIGNIFICANT_DIGITS = 4


def query_metrics(query: MetricsQuery, backend: MetricsBackend) -> MetricsResult:
    frame = backend.fetch(_frame_kind_for(query.signal), query.start, query.end)
    relevant = keep_matching(frame.series, query)
    computed = _compute_signal(query, relevant, frame.grid.point_count)
    ranked = _rank_by_peak(computed)
    shown = ranked[:MAX_SERIES]

    return MetricsResult(
        query=query,
        unit=UNITS[query.signal],
        series=[_to_output_series(one, frame.grid) for one in shown],
        truncated=len(ranked) > MAX_SERIES,
        notes=_notes(query, ranked),
    )


def _frame_kind_for(signal: Signal) -> FrameKind:
    return "duration_buckets" if signal in LATENCY_SIGNALS else "calls"


def _compute_signal(
    query: MetricsQuery, series: list[AlignedSeries], point_count: int
) -> list[AlignedSeries]:
    label_names = [PROMETHEUS_LABEL[group] for group in query.group_by]

    match query.signal:
        case Signal.REQUEST_RATE:
            return sum_by_labels(series, label_names, point_count)
        case Signal.ERROR_RATE:
            return sum_by_labels(keep_errors(series), label_names, point_count)
        case Signal.ERROR_RATIO:
            errors = sum_by_labels(keep_errors(series), label_names, point_count)
            totals = sum_by_labels(series, label_names, point_count)
            return error_ratio(errors, totals)
        case Signal.LATENCY_P50:
            return quantile_by_labels(series, label_names, point_count, quantile=0.5)
        case Signal.LATENCY_P95:
            return quantile_by_labels(series, label_names, point_count, quantile=0.95)


def _rank_by_peak(series: list[AlignedSeries]) -> list[AlignedSeries]:
    """Drop empty series; put the ones with the highest peak first."""
    with_data = [one for one in series if one.has_data()]
    return sorted(with_data, key=lambda one: one.peak(), reverse=True)


def _to_output_series(series: AlignedSeries, grid: TimeGrid) -> Series:
    points = [
        Point(t=datetime.fromtimestamp(timestamp, UTC), v=_round(value))
        for timestamp, value in zip(grid.timestamps(), series.values, strict=True)
    ]
    return Series(labels=to_public_labels(series.labels), points=points)


def _round(value: float | None) -> float | None:
    """Keep 4 significant digits: enough for diagnosis, and every digit costs tokens."""
    if value is None:
        return None
    return float(f"{value:.{SIGNIFICANT_DIGITS}g}")


def _notes(query: MetricsQuery, ranked: list[AlignedSeries]) -> list[str]:
    """Hints for the model about how to read (or fix) this result."""
    notes = []
    if not ranked:
        notes.append("No series matched. Check the service/operation names and span_kind.")
    is_latency = query.signal in LATENCY_SIGNALS
    if is_latency and any(one.peak() >= TOP_FINITE_BUCKET_MS for one in ranked):
        notes.append(
            "Some values hit 15000 ms, the top finite bucket: the real latency is at "
            "least that, possibly much more."
        )
    return notes
