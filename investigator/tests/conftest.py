from datetime import UTC, datetime

import pytest

from fault_atlas.backends.base import FrameKind, RawFrame, RawSeries, grid

T0 = datetime(2026, 11, 30, 2, 0, tzinfo=UTC)


def s(**labels):
    return labels


class FakeLive:
    """Stands in for Prometheus: returns hand-made frames on the requested grid."""

    def __init__(self, frames: dict[FrameKind, list[tuple[dict, list]]]):
        self.frames = frames

    def fetch(self, kind, start, end):
        first, n = grid(start, end)
        series = [RawSeries(labels=lab, values=(vals + [None] * n)[:n]) for lab, vals in self.frames[kind]]
        return RawFrame(kind=kind, start=first, n=n, series=series)


SERVER = "SPAN_KIND_SERVER"


@pytest.fixture
def fake_live():
    calls = [
        (s(service_name="checkout", span_name="PlaceOrder", span_kind=SERVER, status_code="STATUS_CODE_UNSET"), [1.0, 1.0, 0.5, 1.0]),
        (s(service_name="checkout", span_name="PlaceOrder", span_kind=SERVER, status_code="STATUS_CODE_ERROR"), [0.0, None, 0.5, 0.0]),
        (s(service_name="payment", span_name="Charge", span_kind=SERVER, status_code="STATUS_CODE_UNSET"), [2.0, 2.0, 2.0, 2.0]),
        (s(service_name="checkout", span_name="Charge", span_kind="SPAN_KIND_CLIENT", status_code="STATUS_CODE_ERROR"), [9.0, 9.0, 9.0, 9.0]),
    ]
    les = ["10", "100", "+Inf"]
    cum = [0.5, 0.9, 1.0]  # 50% <= 10 ms, 90% <= 100 ms
    buckets = [
        (s(service_name="checkout", span_name="PlaceOrder", span_kind=SERVER, le=le), [c] * 4)
        for le, c in zip(les, cum)
    ]
    return FakeLive({"calls": calls, "duration_buckets": buckets})
