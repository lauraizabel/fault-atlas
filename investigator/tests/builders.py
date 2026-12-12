"""Small helpers to build readable test data (imported by the test modules)."""

from datetime import UTC, datetime, timedelta

from fault_atlas.backends.base import AlignedSeries, Frame, FrameKind, align_to_grid

# A 4-point window: 02:00:00, 02:00:30, 02:01:00, 02:01:30.
WINDOW_START = datetime(2026, 11, 30, 2, 0, tzinfo=UTC)
WINDOW_END = WINDOW_START + timedelta(seconds=90)

NO_SAMPLE = None  # Prometheus had no sample at that instant


def span_calls(
    service: str, operation: str, values: list[float | None], kind="server", status="unset"
) -> AlignedSeries:
    """A series of the "calls" frame, labelled the way Prometheus labels it."""
    return AlignedSeries(
        labels={
            "service_name": service,
            "span_name": operation,
            "span_kind": f"SPAN_KIND_{kind.upper()}",
            "status_code": f"STATUS_CODE_{status.upper()}",
        },
        values=values,
    )


def latency_buckets(
    service: str, operation: str, cumulative_by_le: dict[str, float], points: int = 4
) -> list[AlignedSeries]:
    """One "duration_buckets" series per `le`, each constant over the window."""
    return [
        AlignedSeries(
            labels={
                "service_name": service,
                "span_name": operation,
                "span_kind": "SPAN_KIND_SERVER",
                "le": le,
            },
            values=[rate] * points,
        )
        for le, rate in cumulative_by_le.items()
    ]


class FakePrometheus:
    """Stands in for LiveBackend: returns the given series on the requested grid."""

    def __init__(self, series_by_kind: dict[FrameKind, list[AlignedSeries]]) -> None:
        self._series_by_kind = series_by_kind

    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> Frame:
        return Frame(kind=kind, grid=align_to_grid(start, end), series=self._series_by_kind[kind])
