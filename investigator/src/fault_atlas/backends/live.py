"""LiveBackend: reads base frames from the local lab's Prometheus.

Talks to the loopback port directly (127.0.0.1:9090), never through the frontend proxy:
going through :8080 would create spans in the very telemetry we are investigating.
"""

from __future__ import annotations

import math
from datetime import datetime

import httpx

from fault_atlas.backends.base import (
    BASE_QUERIES,
    BackendError,
    FrameKind,
    RawFrame,
    RawSeries,
    grid,
)
from fault_atlas.metrics.contracts import STEP_SECONDS


class LiveBackend:
    def __init__(self, base_url: str = "http://127.0.0.1:9090", timeout: float = 30.0) -> None:
        self._client = httpx.Client(base_url=base_url, timeout=timeout)

    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> RawFrame:
        first, n = grid(start, end)
        last = first + (n - 1) * STEP_SECONDS
        try:
            r = self._client.get(
                "/api/v1/query_range",
                params={"query": BASE_QUERIES[kind], "start": first, "end": last, "step": STEP_SECONDS},
            )
            r.raise_for_status()
            body = r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise BackendError(f"metrics backend unavailable: {type(exc).__name__}") from exc
        if body.get("status") != "success":
            raise BackendError(f"metrics backend error: {body.get('errorType', 'unknown')}")

        series = []
        for item in body["data"]["result"]:
            values: list[float | None] = [None] * n
            for ts, raw in item["values"]:
                i = (int(ts) - first) // STEP_SECONDS
                v = float(raw)
                if 0 <= i < n and not math.isnan(v):
                    values[i] = v
            series.append(RawSeries(labels=item["metric"], values=values))
        return RawFrame(kind=kind, start=first, n=n, series=series)
