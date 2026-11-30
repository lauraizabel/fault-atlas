"""Pure functions that turn a base frame into the series a MetricsQuery asks for.

Shared by every backend, so live and snapshot results cannot diverge in semantics. The
two operations mirror PromQL and are checked against the real Prometheus in
tests/test_live_parity.py:

- sum_by:              `sum by (keys) (...)`; absent samples are skipped, and a group
                       with no sample at time t has no value at t.
- histogram_quantile:  Prometheus' classic-histogram algorithm (linear interpolation
                       inside the bucket that contains the rank).
"""

from __future__ import annotations

import bisect
import math
from collections.abc import Iterable, Sequence

from fault_atlas.backends.base import RawSeries
from fault_atlas.metrics.contracts import GroupBy, MetricsQuery, SpanKind

SPAN_KIND = {
    SpanKind.SERVER: "SPAN_KIND_SERVER",
    SpanKind.CLIENT: "SPAN_KIND_CLIENT",
    SpanKind.INTERNAL: "SPAN_KIND_INTERNAL",
}
LABEL = {GroupBy.SERVICE: "service_name", GroupBy.OPERATION: "span_name", GroupBy.STATUS: "status_code"}
STATUS = {"STATUS_CODE_OK": "ok", "STATUS_CODE_ERROR": "error", "STATUS_CODE_UNSET": "unset"}

Key = tuple[str, ...]
Values = list[float | None]


def select(series: Iterable[RawSeries], q: MetricsQuery) -> list[RawSeries]:
    out = []
    for s in series:
        lab = s.labels
        if lab.get("span_kind") != SPAN_KIND[q.span_kind]:
            continue
        if q.service is not None and lab.get("service_name") != q.service:
            continue
        if q.operation is not None and lab.get("span_name") != q.operation:
            continue
        out.append(s)
    return out


def sum_by(series: Iterable[RawSeries], keys: Sequence[str], n: int) -> dict[Key, Values]:
    groups: dict[Key, Values] = {}
    for s in series:
        k = tuple(s.labels.get(name, "") for name in keys)
        acc = groups.setdefault(k, [None] * n)
        for i, v in enumerate(s.values):
            if v is not None:
                acc[i] = v if acc[i] is None else acc[i] + v
    return groups


def histogram_quantile(q: float, buckets: Sequence[tuple[float, float]]) -> float | None:
    """Prometheus histogram_quantile for one instant.

    `buckets` are (upper_bound, cumulative_rate) pairs, any order, must include +Inf.
    Returns None where Prometheus returns NaN (no +Inf bucket, or no observations).
    """
    b = sorted(buckets)
    if len(b) < 2 or not math.isinf(b[-1][0]):
        return None
    # Prometheus forces cumulative counts to be monotonic (rates can wobble slightly).
    counts, running = [], 0.0
    for _, c in b:
        running = max(running, c)
        counts.append(running)
    total = counts[-1]
    if total == 0:
        return None
    rank = q * total
    # First bucket whose cumulative count reaches the rank (search excludes +Inf).
    i = bisect.bisect_left(counts, rank, 0, len(counts) - 1)
    if i == len(b) - 1:
        # Rank falls in +Inf: the best answer is the highest finite bound.
        return b[-2][0]
    upper = b[i][0]
    if i == 0 and upper <= 0:
        return upper
    lower = 0.0 if i == 0 else b[i - 1][0]
    below = 0.0 if i == 0 else counts[i - 1]
    in_bucket = counts[i] - below
    return lower + (upper - lower) * ((rank - below) / in_bucket)


def quantile_by(series: Iterable[RawSeries], keys: Sequence[str], n: int, q: float) -> dict[Key, Values]:
    per_le = sum_by(series, [*keys, "le"], n)
    grouped: dict[Key, list[tuple[float, Values]]] = {}
    for k, values in per_le.items():
        grouped.setdefault(k[:-1], []).append((float(k[-1]), values))
    out: dict[Key, Values] = {}
    for k, bucket_series in grouped.items():
        out[k] = [
            histogram_quantile(q, [(le, vals[i]) for le, vals in bucket_series if vals[i] is not None])
            for i in range(n)
        ]
    return out


def ratio(num: dict[Key, Values], den: dict[Key, Values]) -> dict[Key, Values]:
    """errors / total per group. No error sample but traffic present counts as 0 errors;
    no traffic (or zero traffic) gives None, like PromQL's 0/0 = NaN."""
    out: dict[Key, Values] = {}
    for k, total in den.items():
        errs = num.get(k, [None] * len(total))
        out[k] = [
            None if t is None or t == 0 else (e or 0.0) / t
            for e, t in zip(errs, total, strict=True)
        ]
    return out
