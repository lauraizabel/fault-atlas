"""What the model reads: averaged values on a shared timeline, plus an exact summary."""

import math
from datetime import UTC, datetime

import pytest

from fault_atlas.backends.base import AlignedSeries, TimeGrid
from fault_atlas.metrics.contracts import MAX_DISPLAY_POINTS, MetricsQuery
from fault_atlas.metrics.presentation import downsample, downsample_factor, present, summarize

T0 = 1796003700  # 2026-11-30T01:55:00Z, a multiple of 30


@pytest.mark.parametrize(
    ("point_count", "factor"),
    [
        (4, 1),  # short windows are shown as they are
        (31, 1),
        (60, 2),  # unaligned 30 min window
        (61, 2),  # grid-aligned 30 min window (both ends included) -> one value per minute
        (241, 8),  # 2 h -> one value per 4 min, 31 values
    ],
)
def test_downsample_factor(point_count, factor):
    assert downsample_factor(point_count) == factor
    assert math.ceil(point_count / factor) <= MAX_DISPLAY_POINTS + 1


def test_downsample_averages_runs_and_skips_missing():
    values = [0.0, 1.0, None, 3.0, None, None, 5.0]
    #         [  0.5  ] [ 3.0   ] [ None   ] [5.0]  <- runs of 2; last run is shorter
    assert downsample(values, 2) == [0.5, 3.0, None, 5.0]


def test_downsample_with_max_keeps_spikes():
    assert downsample([48.0, 4800.0, 48.0, 48.0], 2, "max") == [4800.0, 48.0]


def test_summary_keeps_the_true_peak_that_averaging_hides():
    grid = TimeGrid(first_timestamp=T0, point_count=4)
    spike = AlignedSeries(labels={}, values=[0.0, 0.9, 0.0, 0.1])

    assert downsample(spike.values, 2) == [0.45, 0.05]  # the spike is halved...
    summary = summarize(spike, grid)
    assert summary.max == 0.9  # ...but the summary still has it,
    assert summary.peak_at == datetime(2026, 11, 30, 1, 55, 30, tzinfo=UTC)  # and when
    assert (summary.min, summary.mean, summary.last) == (0.0, 0.25, 0.1)


def test_flat_series_has_no_peak_time():
    grid = TimeGrid(first_timestamp=T0, point_count=3)
    summary = summarize(AlignedSeries(labels={}, values=[0.0, 0.0, 0.0]), grid)
    assert summary.max == 0.0
    assert summary.peak_at is None  # not "peak at the first instant"


def test_float_noise_does_not_make_a_peak():
    grid = TimeGrid(first_timestamp=T0, point_count=3)
    noisy = AlignedSeries(labels={}, values=[2.0, 2.0000000000000004, 2.0])
    assert summarize(noisy, grid).peak_at is None


def test_series_appearing_mid_window_keeps_its_onset():
    grid = TimeGrid(first_timestamp=T0, point_count=4)
    appears = AlignedSeries(labels={}, values=[None, None, 0.05, 0.05])
    onset = datetime(2026, 11, 30, 1, 56, 0, tzinfo=UTC)  # third instant
    assert summarize(appears, grid).peak_at == onset


def test_summary_of_a_series_without_data():
    grid = TimeGrid(first_timestamp=T0, point_count=2)
    summary = summarize(AlignedSeries(labels={}, values=[None, None]), grid)
    assert summary.max is None and summary.peak_at is None


def test_present_uses_one_timeline_and_rounds_to_3_digits():
    grid = TimeGrid(first_timestamp=T0, point_count=60)
    series = AlignedSeries(labels={"service_name": "checkout"}, values=[1 / 30] * 60)
    query = MetricsQuery.model_validate(
        {"signal": "error_rate", "start": "2026-11-30T01:55:00Z", "end": "2026-11-30T02:25:00Z"}
    )

    result = present(query, grid, [series])

    assert result.timeline.step_seconds == 60
    assert result.timeline.points == 30
    assert result.timeline.end == datetime(2026, 11, 30, 2, 24, 30, tzinfo=UTC)
    assert result.timeline.aggregation == "mean"
    assert result.series[0].labels == {"service": "checkout"}
    assert result.series[0].values == [0.0333] * 30
