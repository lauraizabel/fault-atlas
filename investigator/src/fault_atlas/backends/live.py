"""LiveBackend: reads frames from the local lab's Prometheus.

It calls the loopback port directly (127.0.0.1:9090), never through the frontend proxy
on :8080: going through the proxy would create spans in the very telemetry we are
investigating.
"""

import math
from datetime import datetime
from typing import Any

import httpx

from fault_atlas.backends.base import (
    BASE_QUERIES,
    AlignedSeries,
    BackendError,
    Frame,
    FrameKind,
    TimeGrid,
    align_to_grid,
)


class LiveBackend:
    def __init__(self, base_url: str = "http://127.0.0.1:9090", timeout: float = 30.0) -> None:
        self._client = httpx.Client(base_url=base_url, timeout=timeout)

    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> Frame:
        grid = align_to_grid(start, end)
        prometheus_series = self._query_range(BASE_QUERIES[kind], grid)
        series = [_align(item, grid) for item in prometheus_series]
        return Frame(kind=kind, grid=grid, series=series)

    def _query_range(self, promql: str, grid: TimeGrid) -> list[dict[str, Any]]:
        """Run a Prometheus range query and return `data.result` (one item per series)."""
        params = {
            "query": promql,
            "start": grid.first_timestamp,
            "end": grid.last_timestamp,
            "step": grid.step_seconds,
        }
        try:
            response = self._client.get("/api/v1/query_range", params=params)
            response.raise_for_status()
            body = response.json()
        except (httpx.HTTPError, ValueError) as error:
            raise BackendError(f"metrics backend unavailable: {type(error).__name__}") from error

        if body.get("status") != "success":
            raise BackendError(f"metrics backend error: {body.get('errorType', 'unknown')}")
        return body["data"]["result"]


def _align(prometheus_series: dict[str, Any], grid: TimeGrid) -> AlignedSeries:
    """Prometheus only returns the instants that have data, as [timestamp, "value"] pairs.
    Place each value at its grid position; instants with no data stay None."""
    values: list[float | None] = [None] * grid.point_count
    for timestamp, text in prometheus_series["values"]:
        index = grid.index_of(int(timestamp))
        value = float(text)
        if index is not None and not math.isnan(value):
            values[index] = value
    return AlignedSeries(labels=prometheus_series["metric"], values=values)
