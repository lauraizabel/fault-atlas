"""The backend interface: where raw metric series come from.

Backends are deliberately simple. Each one returns the same two "frames" (tables of
series), always at the finest level of detail we keep:

- "calls":            rate of span calls, per (service, operation, span kind, status)
- "duration_buckets": rate of latency-histogram buckets, per (service, operation, span kind, le)

All filtering, grouping and percentile math happens in ONE shared place
(`fault_atlas.metrics.aggregate`). LiveBackend and SnapshotBackend only differ in *where*
the frame is read from, so they cannot disagree on what a query means.

TS/C# analogy: `MetricsBackend` below is an interface. Python's `Protocol` is structural,
like a TypeScript interface: a class satisfies it by having the right method, without
writing `implements`.
"""

import math
from datetime import UTC, datetime
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict

from fault_atlas.metrics.contracts import RATE_WINDOW, STEP_SECONDS

FrameKind = Literal["calls", "duration_buckets"]

# The only two PromQL queries we ever run. `sum by (...)` keeps just these labels, so
# host_name, collector_instance_id and service_version never reach the model.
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


class TimeGrid(BaseModel):
    """Evenly spaced instants: first_timestamp, first_timestamp + step, ...

    Every series on a grid has exactly `point_count` values, one per instant, so values
    can be stored as a plain list instead of (timestamp, value) pairs.
    """

    model_config = ConfigDict(frozen=True)

    first_timestamp: int  # unix seconds, a multiple of step_seconds
    step_seconds: int = STEP_SECONDS
    point_count: int

    @property
    def last_timestamp(self) -> int:
        return self.first_timestamp + (self.point_count - 1) * self.step_seconds

    def timestamps(self) -> list[int]:
        return [self.first_timestamp + i * self.step_seconds for i in range(self.point_count)]

    def index_of(self, timestamp: int) -> int | None:
        """Position of `timestamp` in the grid, or None if it is not one of its instants."""
        offset = timestamp - self.first_timestamp
        if offset % self.step_seconds != 0:
            return None
        index = offset // self.step_seconds
        return index if 0 <= index < self.point_count else None


def align_to_grid(start: datetime, end: datetime, step_seconds: int = STEP_SECONDS) -> TimeGrid:
    """The grid instants that fall inside [start, end].

    Both backends must use the same grid; otherwise a snapshot and a live query for the
    same window would sample different instants and could not be compared.
    """
    start_seconds = start.astimezone(UTC).timestamp()
    end_seconds = end.astimezone(UTC).timestamp()
    first = math.ceil(start_seconds / step_seconds) * step_seconds
    last = math.floor(end_seconds / step_seconds) * step_seconds
    if last < first:
        raise BackendError("window is shorter than one step")
    return TimeGrid(
        first_timestamp=first,
        step_seconds=step_seconds,
        point_count=(last - first) // step_seconds + 1,
    )


class AlignedSeries(BaseModel):
    """One labelled series whose values line up with a TimeGrid (None = no sample)."""

    labels: dict[str, str]
    values: list[float | None]

    def has_data(self) -> bool:
        return any(value is not None for value in self.values)

    def peak(self) -> float:
        """Highest value, or -infinity if the series has no data (sorts last)."""
        present = [value for value in self.values if value is not None]
        return max(present, default=-math.inf)


class Frame(BaseModel):
    """What a backend returns: series of one kind, all on the same grid."""

    kind: FrameKind
    grid: TimeGrid
    series: list[AlignedSeries]


class BackendError(Exception):
    """A failure the model should see as a tool error (bad window, backend down)."""


class MetricsBackend(Protocol):
    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> Frame: ...
