"""query_metrics end to end, over a snapshot recorded from FakePrometheus."""

from datetime import timedelta

import pytest
from builders import NO_SAMPLE, WINDOW_END, WINDOW_START

from fault_atlas.backends.base import BackendError
from fault_atlas.backends.snapshot import SnapshotBackend, record
from fault_atlas.metrics.contracts import MetricsQuery, Signal
from fault_atlas.metrics.tool import query_metrics


@pytest.fixture
def snapshot(tmp_path, fake_prometheus) -> SnapshotBackend:
    record(fake_prometheus, WINDOW_START, WINDOW_END, tmp_path)
    return SnapshotBackend(tmp_path)


def run(backend, start=WINDOW_START, end=WINDOW_END, **request):
    query = MetricsQuery.model_validate({"start": start, "end": end, **request})
    return query_metrics(query, backend)


def values_by_label(result) -> dict[str, list[float | None]]:
    """{"checkout": [1.0, ...]} for results grouped by a single label."""
    return {
        next(iter(series.labels.values())): [point.v for point in series.points]
        for series in result.series
    }


@pytest.mark.parametrize("signal", list(Signal))
def test_snapshot_gives_the_same_result_as_its_source(fake_prometheus, snapshot, signal):
    assert run(snapshot, signal=signal) == run(fake_prometheus, signal=signal)


def test_request_rate_by_service_highest_first(snapshot):
    result = run(snapshot, signal="request_rate")
    assert values_by_label(result) == {
        "payment": [2.0, 2.0, 2.0, 2.0],
        "checkout": [1.0, 1.0, 1.0, 1.0],  # ok + error
    }
    assert [series.labels["service"] for series in result.series] == ["payment", "checkout"]


def test_client_spans_are_kept_apart(snapshot):
    result = run(snapshot, signal="error_rate", span_kind="client")
    assert values_by_label(result) == {"checkout": [9.0, 9.0, 9.0, 9.0]}


def test_error_ratio(snapshot):
    result = run(snapshot, signal="error_ratio", service="checkout")
    assert values_by_label(result) == {"checkout": [0.0, 0.0, 0.5, 0.0]}


def test_request_rate_by_status_uses_public_names(snapshot):
    result = run(snapshot, signal="request_rate", service="checkout", group_by=["status"])
    assert values_by_label(result) == {
        "unset": [1.0, 1.0, 0.5, 1.0],
        "error": [0.0, NO_SAMPLE, 0.5, 0.0],
    }


def test_latency_percentiles(snapshot):
    assert values_by_label(run(snapshot, signal="latency_p50")) == {"checkout": [10.0] * 4}
    assert values_by_label(run(snapshot, signal="latency_p95")) == {"checkout": [100.0] * 4}


def test_unknown_service_returns_a_hint(snapshot):
    result = run(snapshot, signal="request_rate", service="nope")
    assert result.series == []
    assert "No series matched" in result.notes[0]


def test_window_outside_the_snapshot_is_an_error(snapshot):
    with pytest.raises(BackendError, match="outside"):
        run(
            snapshot,
            signal="request_rate",
            start=WINDOW_START - timedelta(minutes=5),
            end=WINDOW_START,
        )


def test_sub_window_is_sliced(snapshot):
    result = run(
        snapshot,
        signal="error_ratio",
        service="checkout",
        start=WINDOW_START + timedelta(seconds=60),
    )
    assert values_by_label(result) == {"checkout": [0.5, 0.0]}
