"""Backend interface: where raw metric series come from.

Design choice (see ADR 0001): backends are deliberately *dumb*. They return the same two
base frames, always at the finest granularity we keep:

- "calls":            rate[2m] of span calls by (service, span, kind, status)
- "duration_buckets": rate[2m] of duration-histogram buckets by (service, span, kind, le)

All filtering, grouping and percentile math happens in one shared place
(`fault_atlas.metrics.aggregate`). So LiveBackend and SnapshotBackend cannot disagree on
semantics: they only differ in *where the frame is read from*. The alternative (Live
uses PromQL, Snapshot reimplements it) would give two engines that silently drift.

The base PromQL also drops labels we never want the model to see (host_name,
collector_instance_id, service_version): sanitization by construction.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal, Protocol

from pydantic import BaseModel, Field

from fault_atlas.metrics.contracts import RATE_WINDOW, STEP_SECONDS

FrameKind = Literal["calls", "duration_buckets"]

BASE_QUERIES: dict[FrameKind, str] = {
    "calls": (
        "sum by (service_name, span_name, span_kind, status_code) "
        f"(rate(traces_span_metrics_calls_total[{RATE_WINDOW}]))"
    ),
    "duration_buckets": (
        "sum by (service_name, span_name, span_kind, le) "
        f"(rate(traces_span_metrics_duration_milliseconds_bucket[{RATE_WINDOW}]))"
    ),
}


class RawSeries(BaseModel):
    labels: dict[str, str]
    values: list[float | None] = Field(description="aligned to the frame grid; None = no sample")


class RawFrame(BaseModel):
    """Series on a fixed grid: timestamps are start + i * step, i in [0, n)."""

    kind: FrameKind
    start: int = Field(description="unix seconds, multiple of step")
    step: int = STEP_SECONDS
    n: int
    series: list[RawSeries]

    def timestamps(self) -> list[int]:
        return [self.start + i * self.step for i in range(self.n)]


class BackendError(Exception):
    """A failure the model should see as a tool error (bad window, backend down)."""


class MetricsBackend(Protocol):
    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> RawFrame: ...


def grid(start: datetime, end: datetime, step: int = STEP_SECONDS) -> tuple[int, int]:
    """Align [start, end] to the step grid. Returns (first_ts, n_points).

    Both backends must use the same grid, otherwise a snapshot slice and a live query
    for the same window would sample different instants.
    """
    s = int(start.astimezone(UTC).timestamp())
    e = int(end.astimezone(UTC).timestamp())
    first = -(-s // step) * step  # ceil to grid
    last = (e // step) * step  # floor to grid
    if last < first:
        raise BackendError("window is shorter than one step")
    return first, (last - first) // step + 1
