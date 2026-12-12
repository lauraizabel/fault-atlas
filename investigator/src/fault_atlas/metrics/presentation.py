"""Turning full-resolution series into the result the model reads.

This is context engineering: what the model sees decides what it can notice, and
every character costs tokens. Measured on the recorded incident, the old format spent
68% of a result on timestamps repeated in every point of every series, and 57% of the
values just repeated the previous one (30 s steps over metrics that change every 60 s).

So the result now has:
- one shared Timeline instead of a timestamp per point;
- at most MAX_DISPLAY_POINTS values per series, each the average of consecutive points;
- a summary per series computed at FULL resolution, so averaging can never hide the
  true peak or when it happened.
"""

import math
from datetime import UTC, datetime
from statistics import fmean

from fault_atlas.backends.base import AlignedSeries, TimeGrid
from fault_atlas.metrics.contracts import (
    LATENCY_SIGNALS,
    MAX_DISPLAY_POINTS,
    MAX_SERIES,
    UNITS,
    MetricsQuery,
    MetricsResult,
    Series,
    SeriesSummary,
    Timeline,
)
from fault_atlas.metrics.vocabulary import to_public_labels

SIGNIFICANT_DIGITS = 3  # 0.03333 -> 0.0333: plenty for diagnosis, fewer tokens
TOP_FINITE_BUCKET_MS = 15000.0


def present(query: MetricsQuery, grid: TimeGrid, ranked: list[AlignedSeries]) -> MetricsResult:
    """`ranked`: every matching series, highest peak first (see tool.compute_metric)."""
    factor = downsample_factor(grid.point_count)
    timeline = Timeline(
        start=_to_datetime(grid.first_timestamp),
        step_seconds=grid.step_seconds * factor,
        points=math.ceil(grid.point_count / factor),
    )
    return MetricsResult(
        query=query,
        unit=UNITS[query.signal],
        timeline=timeline,
        series=[_present_series(one, grid, factor) for one in ranked[:MAX_SERIES]],
        truncated=len(ranked) > MAX_SERIES,
        notes=_notes(query, ranked),
    )


def downsample_factor(point_count: int, max_points: int = MAX_DISPLAY_POINTS) -> int:
    """How many grid points are averaged into one displayed value.

    30 min at 30 s = 60 points -> factor 2 (one value per minute).
    2 h at 30 s = 241 points   -> factor 9 (one value per 4.5 minutes).
    """
    return max(1, math.ceil(point_count / max_points))


def downsample(values: list[float | None], factor: int) -> list[float | None]:
    """Average each run of `factor` consecutive values, skipping missing ones.
    The last run may be shorter. A run with no data at all stays None."""
    return [_mean(values[start : start + factor]) for start in range(0, len(values), factor)]


def summarize(series: AlignedSeries, grid: TimeGrid) -> SeriesSummary:
    samples = [
        (timestamp, value)
        for timestamp, value in zip(grid.timestamps(), series.values, strict=True)
        if value is not None
    ]
    if not samples:
        return SeriesSummary(min=None, max=None, mean=None, peak_at=None, last=None)

    values = [value for _, value in samples]
    peak_timestamp, peak = max(samples, key=lambda sample: sample[1])  # first one on ties
    lowest = min(values)
    # A flat series has no peak; pointing at its first instant would invite a false lead.
    is_flat = peak == lowest
    return SeriesSummary(
        min=_round(lowest),
        max=_round(peak),
        mean=_round(fmean(values)),
        peak_at=None if is_flat else _to_datetime(peak_timestamp),
        last=_round(values[-1]),
    )


def _present_series(series: AlignedSeries, grid: TimeGrid, factor: int) -> Series:
    return Series(
        labels=to_public_labels(series.labels),
        values=[_round(value) for value in downsample(series.values, factor)],
        summary=summarize(series, grid),
    )


def _mean(values: list[float | None]) -> float | None:
    present_values = [value for value in values if value is not None]
    return fmean(present_values) if present_values else None


def _round(value: float | None) -> float | None:
    if value is None:
        return None
    return float(f"{value:.{SIGNIFICANT_DIGITS}g}")


def _to_datetime(timestamp: int) -> datetime:
    return datetime.fromtimestamp(timestamp, UTC)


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
