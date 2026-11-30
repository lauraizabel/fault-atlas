"""SnapshotBackend: serves frames recorded from the lab, so no Docker is needed.

A snapshot is a directory:

    snapshot.json                  SnapshotManifest (format version + time grid)
    metrics/calls.json             Frame
    metrics/duration_buckets.json  Frame

It holds no run ID, flag name or ground truth: the directory name is the only
identifier, and whoever records it chooses that name. Recording goes through
LiveBackend, so a snapshot is exactly what the live tool would have seen.

Record one while the lab is running:
    python -m fault_atlas.backends.snapshot record --start ISO --end ISO --out DIR
"""

import argparse
from datetime import datetime
from pathlib import Path
from typing import Literal, get_args

from pydantic import BaseModel

from fault_atlas.backends.base import (
    AlignedSeries,
    BackendError,
    Frame,
    FrameKind,
    MetricsBackend,
    TimeGrid,
    align_to_grid,
)

FORMAT_VERSION = 2


class SnapshotManifest(BaseModel):
    format: Literal[2]
    grid: TimeGrid


class SnapshotBackend:
    def __init__(self, directory: Path) -> None:
        self._directory = Path(directory)
        manifest_path = self._directory / "snapshot.json"
        self._grid = SnapshotManifest.model_validate_json(manifest_path.read_text()).grid
        self._frames: dict[FrameKind, Frame] = {}  # loaded lazily, then cached

    def fetch(self, kind: FrameKind, start: datetime, end: datetime) -> Frame:
        requested = align_to_grid(start, end, self._grid.step_seconds)
        first_index = self._grid.index_of(requested.first_timestamp)
        last_index = self._grid.index_of(requested.last_timestamp)
        if first_index is None or last_index is None:
            raise BackendError("requested window is outside the recorded incident window")

        recorded = self._load(kind)
        sliced = [
            AlignedSeries(labels=series.labels, values=series.values[first_index : last_index + 1])
            for series in recorded.series
        ]
        # A series with no sample in this window would not appear in a live query either.
        return Frame(kind=kind, grid=requested, series=[s for s in sliced if s.has_data()])

    def _load(self, kind: FrameKind) -> Frame:
        if kind not in self._frames:
            path = self._directory / "metrics" / f"{kind}.json"
            self._frames[kind] = Frame.model_validate_json(path.read_text())
        return self._frames[kind]


def record(source: MetricsBackend, start: datetime, end: datetime, directory: Path) -> None:
    """Fetch every frame kind from `source` and write them as a snapshot."""
    directory = Path(directory)
    (directory / "metrics").mkdir(parents=True, exist_ok=True)

    frames = [source.fetch(kind, start, end) for kind in get_args(FrameKind)]
    for frame in frames:
        (directory / "metrics" / f"{frame.kind}.json").write_text(frame.model_dump_json())

    manifest = SnapshotManifest(format=FORMAT_VERSION, grid=frames[0].grid)
    (directory / "snapshot.json").write_text(manifest.model_dump_json())


def _main() -> None:
    from fault_atlas.backends.live import LiveBackend

    parser = argparse.ArgumentParser(prog="python -m fault_atlas.backends.snapshot")
    commands = parser.add_subparsers(dest="command", required=True)
    record_command = commands.add_parser("record", help="record frames from the local Prometheus")
    record_command.add_argument("--start", required=True, type=datetime.fromisoformat)
    record_command.add_argument("--end", required=True, type=datetime.fromisoformat)
    record_command.add_argument("--out", required=True, type=Path)
    record_command.add_argument("--prometheus", default="http://127.0.0.1:9090")
    args = parser.parse_args()

    if args.start.tzinfo is None or args.end.tzinfo is None:
        parser.error("--start/--end need a timezone, e.g. 2026-11-30T01:55:00+00:00")
    record(LiveBackend(args.prometheus), args.start, args.end, args.out)
    print(f"snapshot written to {args.out}")


if __name__ == "__main__":
    _main()
