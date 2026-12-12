"""Pure functions that turn a frame's series into the series a query asks for.

Every function takes series and returns series, with no I/O. They are shared by every
backend, so a live query and a snapshot query go through the same math. Two of them
reproduce PromQL, and tests/test_live_parity.py checks them against the real Prometheus:

- sum_by_labels       = PromQL `sum by (labels) (...)`
- histogram_quantile  = PromQL `histogram_quantile(q, ...)` for classic histograms
"""

import math
from collections.abc import Iterable
from dataclasses import dataclass

from fault_atlas.backends.base import AlignedSeries
from fault_atlas.metrics.contracts import MetricsQuery
from fault_atlas.metrics.vocabulary import PROMETHEUS_ERROR_STATUS, PROMETHEUS_SPAN_KIND

# ---------------------------------------------------------------------------- filtering


def keep_matching(series: Iterable[AlignedSeries], query: MetricsQuery) -> list[AlignedSeries]:
    """Series for the query's span kind, and its service / operation when given."""
    return [one for one in series if _matches(one.labels, query)]


def _matches(labels: dict[str, str], query: MetricsQuery) -> bool:
    if labels.get("span_kind") != PROMETHEUS_SPAN_KIND[query.span_kind]:
        return False
    if query.service is not None and labels.get("service_name") != query.service:
        return False
    if query.operation is not None and labels.get("span_name") != query.operation:
        return False
    return True


def keep_errors(series: Iterable[AlignedSeries]) -> list[AlignedSeries]:
    return [one for one in series if one.labels.get("status_code") == PROMETHEUS_ERROR_STATUS]


# ----------------------------------------------------------------------------- grouping


def sum_by_labels(
    series: Iterable[AlignedSeries], label_names: list[str], point_count: int
) -> list[AlignedSeries]:
    """PromQL `sum by (label_names)`: add up the series that share those label values.

    At each instant, missing samples are skipped. If no series in a group has a sample
    at an instant, the group has no value there (None), as in Prometheus.
    """
    # Key: the group's label values, e.g. ("checkout", "SPAN_KIND_SERVER").
    # A tuple works as a composite key, like a Map<string, ...> keyed by a joined string.
    totals: dict[tuple[str, ...], list[float | None]] = {}
    for one in series:
        group = tuple(one.labels.get(name, "") for name in label_names)
        running = totals.setdefault(group, [None] * point_count)
        for index, value in enumerate(one.values):
            if value is None:
                continue
            current = running[index]
            running[index] = value if current is None else current + value

    return [
        AlignedSeries(labels=dict(zip(label_names, group, strict=True)), values=values)
        for group, values in totals.items()
    ]


def error_ratio(errors: list[AlignedSeries], totals: list[AlignedSeries]) -> list[AlignedSeries]:
    """errors / total for each group (both lists must be grouped by the same labels)."""
    errors_by_group = {_group_key(one.labels): one for one in errors}
    result = []
    for total in totals:
        matching_errors = errors_by_group.get(_group_key(total.labels))
        error_values = matching_errors.values if matching_errors else [None] * len(total.values)
        ratios = [
            _ratio(error_value, total_value)
            for error_value, total_value in zip(error_values, total.values, strict=True)
        ]
        result.append(AlignedSeries(labels=total.labels, values=ratios))
    return result


def _ratio(errors: float | None, total: float | None) -> float | None:
    if total is None or total == 0:
        return None  # no traffic: a ratio is meaningless (PromQL gives NaN for 0/0)
    return (errors or 0.0) / total  # traffic but no error sample means zero errors


def _group_key(labels: dict[str, str]) -> frozenset[tuple[str, str]]:
    """A hashable copy of the labels, so it can be used as a dict key."""
    return frozenset(labels.items())


# ---------------------------------------------------------------------------- latencies


@dataclass(frozen=True)
class Bucket:
    """One bucket of a latency histogram at one instant."""

    upper_bound: float  # the `le` label in ms; math.inf for the "+Inf" bucket
    cumulative_rate: float  # observations per second with latency <= upper_bound


def quantile_by_labels(
    series: Iterable[AlignedSeries], label_names: list[str], point_count: int, quantile: float
) -> list[AlignedSeries]:
    """PromQL `histogram_quantile(quantile, sum by (le, label_names) (...))`."""
    per_bucket = sum_by_labels(series, [*label_names, "le"], point_count)

    # Gather the bucket series of each group: {group key: [bucket series, ...]}.
    buckets_by_group: dict[frozenset[tuple[str, str]], list[AlignedSeries]] = {}
    for bucket_series in per_bucket:
        buckets_by_group.setdefault(_group_key(_without_le(bucket_series.labels)), []).append(
            bucket_series
        )

    result = []
    for bucket_series_list in buckets_by_group.values():
        values = [
            histogram_quantile(quantile, _histogram_at(bucket_series_list, index))
            for index in range(point_count)
        ]
        labels = _without_le(bucket_series_list[0].labels)
        result.append(AlignedSeries(labels=labels, values=values))
    return result


def _without_le(labels: dict[str, str]) -> dict[str, str]:
    return {name: value for name, value in labels.items() if name != "le"}


def _histogram_at(bucket_series_list: list[AlignedSeries], index: int) -> list[Bucket]:
    """The histogram at one instant: every bucket that has a sample there."""
    buckets = []
    for bucket_series in bucket_series_list:
        rate = bucket_series.values[index]
        if rate is not None:
            buckets.append(Bucket(float(bucket_series.labels["le"]), rate))
    return buckets


def histogram_quantile(quantile: float, buckets: list[Bucket]) -> float | None:
    """Prometheus' estimate of a percentile from cumulative histogram buckets.

    Find the bucket where the target rank falls, then assume observations are spread
    evenly inside it and interpolate linearly. Returns None where Prometheus returns
    NaN: no "+Inf" bucket, or no observations at all.
    """
    ordered = sorted(buckets, key=lambda bucket: bucket.upper_bound)
    if len(ordered) < 2 or not math.isinf(ordered[-1].upper_bound):
        return None

    cumulative = _make_non_decreasing([bucket.cumulative_rate for bucket in ordered])
    total = cumulative[-1]
    if total == 0:
        return None

    target_rank = quantile * total
    index = _first_bucket_reaching(cumulative, target_rank)

    if index == len(ordered) - 1:
        # The rank is in the "+Inf" bucket: the best we can say is "above the top bound".
        return ordered[-2].upper_bound

    upper = ordered[index].upper_bound
    if index == 0 and upper <= 0:
        return upper

    lower = 0.0 if index == 0 else ordered[index - 1].upper_bound
    count_below = 0.0 if index == 0 else cumulative[index - 1]
    count_inside = cumulative[index] - count_below
    fraction_of_bucket = (target_rank - count_below) / count_inside
    return lower + (upper - lower) * fraction_of_bucket


def _make_non_decreasing(counts: list[float]) -> list[float]:
    """Cumulative counts must never go down; rates can wobble, so Prometheus fixes that."""
    fixed, highest = [], 0.0
    for count in counts:
        highest = max(highest, count)
        fixed.append(highest)
    return fixed


def _first_bucket_reaching(cumulative: list[float], target_rank: float) -> int:
    """Index of the first finite bucket whose cumulative count reaches the rank, or the
    index of the "+Inf" bucket (the last one) if none does."""
    last_finite = len(cumulative) - 2
    for index in range(last_finite + 1):
        if cumulative[index] >= target_rank:
            return index
    return len(cumulative) - 1
