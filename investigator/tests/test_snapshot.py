from datetime import timedelta

import pytest

from conftest import T0
from fault_atlas.backends.base import BackendError
from fault_atlas.backends.snapshot import SnapshotBackend, record
from fault_atlas.metrics.contracts import MetricsQuery
from fault_atlas.metrics.tool import query_metrics

WINDOW = (T0, T0 + timedelta(seconds=90))  # 4 grid points


@pytest.fixture
def snap(tmp_path, fake_live):
    record(fake_live, *WINDOW, tmp_path)
    return SnapshotBackend(tmp_path)


def run(backend, **kw):
    return query_metrics(MetricsQuery(start=WINDOW[0], end=WINDOW[1], **kw), backend)


def values(result):
    return {tuple(s.labels.values()): [p.v for p in s.points] for s in result.series}


def test_snapshot_equals_live(fake_live, snap):
    for signal in ["request_rate", "error_rate", "error_ratio", "latency_p50", "latency_p95"]:
        assert run(snap, signal=signal) == run(fake_live, signal=signal)


def test_request_rate_by_service_ranked_by_peak(snap):
    r = run(snap, signal="request_rate")
    assert values(r) == {("payment",): [2.0] * 4, ("checkout",): [1.0, 1.0, 1.0, 1.0]}
    assert [s.labels["service"] for s in r.series] == ["payment", "checkout"]


def test_client_spans_are_separate(snap):
    r = run(snap, signal="error_rate", span_kind="client")
    assert values(r) == {("checkout",): [9.0] * 4}


def test_error_ratio_and_status_labels(snap):
    assert values(run(snap, signal="error_ratio", service="checkout")) == {("checkout",): [0.0, 0.0, 0.5, 0.0]}
    r = run(snap, signal="request_rate", service="checkout", group_by=["status"])
    assert values(r) == {("unset",): [1.0, 1.0, 0.5, 1.0], ("error",): [0.0, None, 0.5, 0.0]}


def test_latency(snap):
    assert values(run(snap, signal="latency_p50")) == {("checkout",): [10.0] * 4}
    r = run(snap, signal="latency_p95")
    assert values(r) == {("checkout",): [100.0] * 4}


def test_no_match_gives_a_hint(snap):
    r = run(snap, signal="request_rate", service="nope")
    assert r.series == [] and "No series matched" in r.notes[0]


def test_window_outside_snapshot(snap):
    with pytest.raises(BackendError, match="outside"):
        query_metrics(
            MetricsQuery(signal="request_rate", start=T0 - timedelta(minutes=5), end=T0), snap
        )


def test_sub_window_slices(snap):
    r = query_metrics(
        MetricsQuery(signal="error_ratio", service="checkout", start=T0 + timedelta(seconds=60), end=WINDOW[1]),
        snap,
    )
    assert values(r) == {("checkout",): [0.5, 0.0]}
