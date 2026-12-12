"""Parity with the real Prometheus: our Python math must give the same numbers as PromQL.

Runs only while the local lab is up; skipped otherwise. Each case runs the tool
(frame + Python math) and an equivalent hand-written PromQL query on the same grid, then
compares every point. A last test records a snapshot of the same window and checks it
answers exactly like the live backend.
"""

from datetime import UTC, datetime, timedelta

import httpx
import pytest

from fault_atlas.backends.base import align_to_grid
from fault_atlas.backends.live import LiveBackend
from fault_atlas.backends.snapshot import SnapshotBackend, record
from fault_atlas.metrics.contracts import MetricsQuery, MetricsResult
from fault_atlas.metrics.tool import query_metrics
from fault_atlas.metrics.vocabulary import to_public_labels

PROMETHEUS = "http://127.0.0.1:9090"

try:
    httpx.get(f"{PROMETHEUS}/-/ready", timeout=2).raise_for_status()
except httpx.HTTPError:
    pytest.skip("local Prometheus not reachable", allow_module_level=True)

pytestmark = pytest.mark.live

# A finished 20-minute window (the last 2 minutes may still be filling in).
END = datetime.now(UTC).replace(second=0, microsecond=0) - timedelta(minutes=2)
START = END - timedelta(minutes=20)

SERVER_CALLS = 'traces_span_metrics_calls_total{span_kind="SPAN_KIND_SERVER"%s}'
SERVER_BUCKETS = 'traces_span_metrics_duration_milliseconds_bucket{span_kind="SPAN_KIND_SERVER"%s}'
CHECKOUT = ',service_name="checkout"'
FRONTEND = ',service_name="frontend"'
ERRORS = ',status_code="STATUS_CODE_ERROR"'

# (tool request, equivalent PromQL)
CASES = [
    (
        {"signal": "request_rate"},
        f"sum by (service_name) (rate({SERVER_CALLS % ''}[2m]))",
    ),
    (
        {"signal": "error_rate", "group_by": []},
        f"sum(rate({SERVER_CALLS % ERRORS}[2m]))",
    ),
    (
        {"signal": "request_rate", "service": "checkout", "group_by": ["operation", "status"]},
        f"sum by (span_name, status_code) (rate({SERVER_CALLS % CHECKOUT}[2m]))",
    ),
    (
        {"signal": "latency_p95"},
        f"histogram_quantile(0.95, sum by (le, service_name) (rate({SERVER_BUCKETS % ''}[2m])))",
    ),
    (
        {"signal": "latency_p50", "service": "frontend", "group_by": ["operation"]},
        f"histogram_quantile(0.5, sum by (le, span_name) (rate({SERVER_BUCKETS % FRONTEND}[2m])))",
    ),
]

SeriesByLabels = dict[frozenset[tuple[str, str]], list[float | None]]


def run_promql(promql: str) -> SeriesByLabels:
    grid = align_to_grid(START, END)
    params = {
        "query": promql,
        "start": grid.first_timestamp,
        "end": grid.last_timestamp,
        "step": grid.step_seconds,
    }
    body = httpx.get(f"{PROMETHEUS}/api/v1/query_range", params=params).json()

    result: SeriesByLabels = {}
    for item in body["data"]["result"]:
        by_timestamp = {int(t): float(v) for t, v in item["values"] if v != "NaN"}
        values = [by_timestamp.get(t) for t in grid.timestamps()]
        if any(v is not None for v in values):
            result[frozenset(to_public_labels(item["metric"]).items())] = values
    return result


def run_tool(backend, request: dict) -> MetricsResult:
    query = MetricsQuery.model_validate({"start": START, "end": END, **request})
    result = query_metrics(query, backend)
    assert not result.truncated, "a parity case must not be truncated"
    return result


def as_series_by_labels(result: MetricsResult) -> SeriesByLabels:
    return {
        frozenset(series.labels.items()): [point.v for point in series.points]
        for series in result.series
    }


@pytest.mark.parametrize(("request_", "promql"), CASES)
def test_tool_matches_promql(request_, promql):
    ours = as_series_by_labels(run_tool(LiveBackend(PROMETHEUS), request_))
    prometheus = run_promql(promql)

    assert ours.keys() == prometheus.keys()
    for labels, expected_values in prometheus.items():
        for our_value, expected in zip(ours[labels], expected_values, strict=True):
            if expected is None:
                assert our_value is None, labels
            else:  # we round to 4 significant digits, hence the tolerance
                assert our_value == pytest.approx(expected, rel=1e-3, abs=1e-9), labels


def test_snapshot_answers_like_live(tmp_path):
    live = LiveBackend(PROMETHEUS)
    record(live, START, END, tmp_path)
    snapshot = SnapshotBackend(tmp_path)
    for request_, _ in CASES:
        assert run_tool(snapshot, request_) == run_tool(live, request_)
