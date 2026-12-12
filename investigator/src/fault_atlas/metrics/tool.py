"""`query_metrics`: the function the agent loop will call when the model asks for it.

No LLM is involved here. The model only produces the *arguments* (a MetricsQuery);
this deterministic code produces the evidence. That split is what makes the agent
testable: the tool is ordinary code with ordinary tests, and the model is judged
separately (which queries it chose, and what it concluded).

Two stages, each testable on its own:

    compute_metric:  fetch frame -> keep matching series -> compute signal -> rank
                     (full 30 s resolution; checked point by point against PromQL)
    present:         limit series -> average into <= 30 points -> summarize -> format
                     (what the model reads; see metrics/presentation.py)
"""

from dataclasses import dataclass

from fault_atlas.backends.base import AlignedSeries, FrameKind, MetricsBackend, TimeGrid
from fault_atlas.metrics.aggregate import (
    error_ratio,
    keep_errors,
    keep_matching,
    quantile_by_labels,
    sum_by_labels,
)
from fault_atlas.metrics.contracts import LATENCY_SIGNALS, MetricsQuery, MetricsResult, Signal
from fault_atlas.metrics.presentation import present
from fault_atlas.metrics.vocabulary import PROMETHEUS_LABEL


def query_metrics(query: MetricsQuery, backend: MetricsBackend) -> MetricsResult:
    computed = compute_metric(query, backend)
    return present(query, computed.grid, computed.series)


@dataclass(frozen=True)
class ComputedMetric:
    """Every matching series at full resolution, highest peak first, none empty."""

    grid: TimeGrid
    series: list[AlignedSeries]


def compute_metric(query: MetricsQuery, backend: MetricsBackend) -> ComputedMetric:
    frame = backend.fetch(_frame_kind_for(query.signal), query.start, query.end)
    relevant = keep_matching(frame.series, query)
    computed = _compute_signal(query, relevant, frame.grid.point_count)
    return ComputedMetric(grid=frame.grid, series=_rank_by_peak(computed))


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
