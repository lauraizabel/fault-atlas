"""Tool contract for `query_metrics`: what the model may ask and what it gets back.

This module is the boundary between the LLM and the telemetry. Three ideas shape it:

1. The model does NOT write PromQL. It picks from a small vocabulary (signal, service,
   operation, span kind, grouping). Free-form queries could not be replayed from a
   snapshot, could be expensive, and would make runs hard to compare.
2. Field descriptions are part of the prompt. When the model is given this tool, the
   JSON Schema generated from these classes (including every `description=`) is sent to
   it. Writing them is prompt engineering, so they state units, limits and pitfalls.
3. Validation happens here, before any backend runs. An invalid request from the model
   becomes a precise error message it can correct, not a bad query.
"""

from datetime import datetime, timedelta
from enum import StrEnum
from typing import Literal, Self

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

STEP_SECONDS = 30
"""Grid resolution. Span metrics are scraped every 60 s; a 30 s step shows every sample."""

RATE_WINDOW = "2m"
"""Every rate is a rate over the previous 2 minutes (shorter windows return no data)."""

MAX_WINDOW = timedelta(hours=2)
MAX_SERIES = 20
MAX_DISPLAY_POINTS = 30
"""Display steps per series (MAX_DISPLAY_POINTS + 1 values, since the grid includes both
ends of the window). Longer windows are aggregated into wider steps."""


class Signal(StrEnum):
    REQUEST_RATE = "request_rate"
    ERROR_RATE = "error_rate"
    ERROR_RATIO = "error_ratio"
    LATENCY_P50 = "latency_p50"
    LATENCY_P95 = "latency_p95"


class SpanKind(StrEnum):
    SERVER = "server"
    CLIENT = "client"
    INTERNAL = "internal"


class GroupBy(StrEnum):
    SERVICE = "service"
    OPERATION = "operation"
    STATUS = "status"


LATENCY_SIGNALS = {Signal.LATENCY_P50, Signal.LATENCY_P95}

UNITS = {
    Signal.REQUEST_RATE: "calls/s",
    Signal.ERROR_RATE: "calls/s",
    Signal.ERROR_RATIO: "fraction (0-1)",
    Signal.LATENCY_P50: "ms",
    Signal.LATENCY_P95: "ms",
}


class MetricsQuery(BaseModel):
    """Query RED metrics (rate, errors, duration) derived from trace spans."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    signal: Signal = Field(
        description=(
            "request_rate: spans per second. error_rate: spans per second with error "
            "status. error_ratio: error_rate / request_rate, 0-1. latency_p50 / "
            "latency_p95: span duration percentile in milliseconds, estimated from "
            "histogram buckets (top finite bucket is 15000 ms, so 15000 means 'at "
            "least 15 s', not an exact value)."
        )
    )
    service: str | None = Field(
        default=None,
        pattern=r"^[a-z0-9][a-z0-9-]{0,39}$",
        description="Exact service name, e.g. 'checkout'. Omit for all services.",
    )
    operation: str | None = Field(
        default=None,
        min_length=1,
        max_length=200,
        description="Exact span name, e.g. 'oteldemo.CartService/GetCart'. Omit for all.",
    )
    span_kind: SpanKind = Field(
        default=SpanKind.SERVER,
        description=(
            "server: work a service did for its callers (its own health). client: calls "
            "a service made to its dependencies, seen from the caller's side."
        ),
    )
    group_by: list[GroupBy] = Field(
        default_factory=lambda: [GroupBy.SERVICE],
        max_length=2,
        description=(
            "Labels that split the result into series. Empty list = one total series. "
            "'status' (ok / error / unset) only applies to request_rate."
        ),
    )
    start: AwareDatetime = Field(description="Window start, ISO 8601 with timezone.")
    end: AwareDatetime = Field(
        description="Window end, ISO 8601 with timezone. At most 2 h after start."
    )

    @model_validator(mode="after")
    def _check(self) -> Self:
        if self.end <= self.start:
            raise ValueError("end must be after start")
        if self.end - self.start > MAX_WINDOW:
            raise ValueError(f"window is longer than {MAX_WINDOW}; narrow start/end")
        if len(set(self.group_by)) != len(self.group_by):
            raise ValueError("group_by has duplicates")
        if GroupBy.STATUS in self.group_by and self.signal is not Signal.REQUEST_RATE:
            raise ValueError("group_by 'status' only applies to request_rate")
        return self


# ------------------------------------------------------------------------------ output
# The result is sent back to the model, so its shape is context engineering: every
# character costs tokens and attention. Timestamps are written once (Timeline), each
# series carries plain values on that timeline, and a summary gives the exact extremes.


class Timeline(BaseModel):
    """The instants every series' `values` refer to: start, start + step, ..., end."""

    start: datetime
    end: datetime = Field(description="Time of the last value. It may be closer than one step.")
    step_seconds: int = Field(
        description="Each value covers this step from its time; the last may cover less."
    )
    points: int
    aggregation: Literal["mean", "max"] = Field(
        description=(
            "How raw 30 s points are combined into one value: mean for rates, max for "
            "latency percentiles and error_ratio (averaging those would hide spikes)."
        )
    )


class SeriesSummary(BaseModel):
    """Computed at full resolution, so `max` is the true peak even when the averaged
    `values` smooth it out. All fields are null if the series has no data."""

    min: float | None
    max: float | None
    mean: float | None
    peak_at: datetime | None = Field(
        description="When `max` was first reached; null if the series is flat."
    )
    last: float | None = Field(description="Last value with data in the window.")


class Series(BaseModel):
    labels: dict[str, str]
    values: list[float | None] = Field(
        description="One value per timeline point; null = no data at that time."
    )
    summary: SeriesSummary


class MetricsResult(BaseModel):
    query: MetricsQuery
    unit: str
    rate_window: str = RATE_WINDOW
    timeline: Timeline
    series: list[Series]
    truncated: bool = Field(
        description=f"True if more than {MAX_SERIES} series matched; the highest peaks are kept."
    )
    notes: list[str] = Field(default_factory=list)
