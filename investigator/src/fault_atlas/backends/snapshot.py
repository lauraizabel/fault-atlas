"""SnapshotBackend: serves base frames recorded from the lab, no Docker needed.

Layout of a snapshot directory:

    snapshot.json                 {"format": 1, "start": <unix>, "step": 30, "n": <points>}
    metrics/calls.json            RawFrame
    metrics/duration_buckets.json RawFrame

A snapshot holds no run ID, flag name or ground truth: its directory name is the only
identifier, and the caller chooses it. Recording reuses LiveBackend, so a snapshot is
by construction exactly what the live tool would have seen.

Record one (lab running):
    python -m fault_atlas.backends.snapshot record --start ISO --end ISO --out DIR
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime
from pathlib import Path
from typing import get_args

from fault_atlas.backends.base import BackendError, FrameKind, RawFrame, RawSeries, grid

FORMAT = 1


class SnapshotBackend:
    def __init__(self, root: Path) -> None:
        self._root = Path(root)
        meta = json.loads((self._root / "snapshot.json").read_text())
        if meta.get("format") != FORMAT:
            raise ValueError(f"unsupported snapshot format: {meta.get('format')}")
        self._start, self._step, self._n = meta["start"], meta["step"], meta["n"]
        self._frames: dict[str, RawFrame] = {}

    def _frame(self, kind: FrameKind) -> RawFrame:
        if kind not in self._frames:
            path = self._root / "metrics" / f"{kind}.json"
            self._frames[kind] = RawFrame.model_validate_json(path.read_text())
        return self._frames[kind]

    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> RawFrame:
        first, n = grid(start, end, self._step)
        offset = (first - self._start) // self._step
        if offset < 0 or offset + n > self._n:
            raise BackendError("requested window is outside the recorded incident window")
        frame = self._frame(kind)
        series = [
            RawSeries(labels=s.labels, values=s.values[offset : offset + n])
            for s in frame.series
        ]
        # A series with no sample in the slice would not exist in a live query either.
        series = [s for s in series if any(v is not None for v in s.values)]
        return RawFrame(kind=kind, start=first, step=self._step, n=n, series=series)


def record(live, start: datetime, end: datetime, out: Path) -> None:
    out = Path(out)
    (out / "metrics").mkdir(parents=True, exist_ok=True)
    frames = {kind: live.fetch(kind, start, end) for kind in get_args(FrameKind)}
    for kind, frame in frames.items():
        (out / "metrics" / f"{kind}.json").write_text(frame.model_dump_json())
    any_frame = next(iter(frames.values()))
    meta = {"format": FORMAT, "start": any_frame.start, "step": any_frame.step, "n": any_frame.n}
    (out / "snapshot.json").write_text(json.dumps(meta))


def _main() -> None:
    from fault_atlas.backends.live import LiveBackend

    p = argparse.ArgumentParser(prog="python -m fault_atlas.backends.snapshot")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("record", help="record base frames from the local Prometheus")
    r.add_argument("--start", required=True, type=datetime.fromisoformat)
    r.add_argument("--end", required=True, type=datetime.fromisoformat)
    r.add_argument("--out", required=True, type=Path)
    r.add_argument("--prometheus", default="http://127.0.0.1:9090")
    a = p.parse_args()
    if a.start.tzinfo is None or a.end.tzinfo is None:
        p.error("--start/--end need a timezone, e.g. 2026-11-30T01:55:00+00:00")
    record(LiveBackend(a.prometheus), a.start, a.end, a.out)
    print(f"snapshot written to {a.out}")


if __name__ == "__main__":
    _main()
