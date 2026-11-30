"""Parity with the real Prometheus: our Python aggregation must equal PromQL.

Runs only with the local lab up. For each case it runs the tool (base frame + Python
math) and the equivalent hand-written PromQL, on the same grid, and compares every
point. It also records a snapshot of the same window and checks it gives an identical
result, which proves the snapshot round trip is lossless.
"""

from datetime import UTC, datetime, timedelta

import httpx
import pytest

from fault_atlas.backends.base import grid
from fault_atlas.backends.live import LiveBackend
from fault_atlas.backends.snapshot import SnapshotBackend, record
from fault_atlas.metrics.contracts import MetricsQuery
from fault_atlas.metrics.tool import query_metrics

PROM = "http://127.0.0.1:9090"

try:
    httpx.get(f"{PROM}/-/ready", timeout=2).raise_for_status()
except httpx.HTTPError:
    pytest.skip("local Prometheus not reachable", allow_module_level=True)

pytestmark = pytest.mark.live

END = datetime.now(UTC).replace(second=0, microsecond=0) - timedelta(minutes=2)
START = END - timedelta(minutes=20)

CALLS = 'traces_span_metrics_calls_total{span_kind="SPAN_KIND_SERVER"%s}'
BUCKETS = 'traces_span_metrics_duration_milliseconds_bucket{span_kind="SPAN_KIND_SERVER"%s}'

CASES = [
    (dict(signal="request_rate"), f"sum by (service_name) (rate({CALLS % ''}[2m]))", ["service_name"]),
    (dict(signal="error_rate", group_by=[]), f"sum(rate({CALLS % ',status_code=\"STATUS_CODE_ERROR\"'}[2m]))", []),
    (
        dict(signal="request_rate", service="checkout", group_by=["operation", "status"]),
        f"sum by (span_name, status_code) (rate({CALLS % ',service_name=\"checkout\"'}[2m]))",
        ["span_name", "status_code"],
    ),
    (
        dict(signal="latency_p95"),
        f"histogram_quantile(0.95, sum by (le, service_name) (rate({BUCKETS % ''}[2m])))",
        ["service_name"],
    ),
    (
        dict(signal="latency_p50", service="frontend", group_by=["operation"]),
        f"histogram_quantile(0.5, sum by (le, span_name) (rate({BUCKETS % ',service_name=\"frontend\"'}[2m])))",
        ["span_name"],
    ),
]
STATUS = {"STATUS_CODE_OK": "ok", "STATUS_CODE_ERROR": "error", "STATUS_CODE_UNSET": "unset"}


def promql(query, label_names):
    first, n = grid(START, END)
    r = httpx.get(
        f"{PROM}/api/v1/query_range",
        params={"query": query, "start": first, "end": first + (n - 1) * 30, "step": 30},
    ).json()
    out = {}
    for item in r["data"]["result"]:
        key = tuple(STATUS.get(item["metric"].get(k, ""), item["metric"].get(k, "")) for k in label_names)
        pts = {int(t): float(v) for t, v in item["values"] if v != "NaN"}
        out[key] = [pts.get(first + i * 30) for i in range(n)]
    return {k: v for k, v in out.items() if any(x is not None for x in v)}


def tool(backend, kw):
    r = query_metrics(MetricsQuery(start=START, end=END, **kw), backend)
    assert not r.truncated, "parity case must not truncate"
    return r, {tuple(s.labels.values()): [p.v for p in s.points] for s in r.series}


@pytest.mark.parametrize("kw, query, labels", CASES)
def test_tool_matches_promql(kw, query, labels):
    _, got = tool(LiveBackend(PROM), kw)
    expected = promql(query, labels)
    assert got.keys() == expected.keys()
    for key in expected:
        for g, e in zip(got[key], expected[key], strict=True):
            assert (g is None) == (e is None), key
            if e is not None:
                assert g == pytest.approx(e, rel=1e-3, abs=1e-9), key


def test_snapshot_round_trip(tmp_path):
    live = LiveBackend(PROM)
    record(live, START, END, tmp_path)
    snap = SnapshotBackend(tmp_path)
    for kw, _, _ in CASES:
        assert tool(snap, kw)[0] == tool(live, kw)[0]
