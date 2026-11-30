"""The math, checked on small hand-computed cases."""

import math

import pytest

from fault_atlas.backends.base import AlignedSeries
from fault_atlas.metrics.aggregate import Bucket, error_ratio, histogram_quantile, sum_by_labels

# 100 observations: 50 at or below 10 ms, 90 at or below 100 ms, all 100 below +Inf.
HISTOGRAM = [Bucket(10, 50), Bucket(100, 90), Bucket(math.inf, 100)]


@pytest.mark.parametrize(
    ("quantile", "buckets", "expected"),
    [
        (0.5, HISTOGRAM, 10.0),  # rank 50 is exactly the top of the first bucket
        (0.7, HISTOGRAM, 55.0),  # rank 70: 20 of the 40 in (10, 100] -> 10 + 90 * 0.5
        (0.25, HISTOGRAM, 5.0),  # rank 25: half of the first bucket -> 0 + 10 * 0.5
        (0.95, HISTOGRAM, 100.0),  # rank 95 is in +Inf -> highest finite bound
        (0.5, list(reversed(HISTOGRAM)), 10.0),  # input order does not matter
        (0.5, [Bucket(10, 0), Bucket(math.inf, 0)], None),  # no observations
        (0.5, [Bucket(10, 5), Bucket(100, 9)], None),  # no +Inf bucket
        # 60 then 55: counts can't go down, so 55 is read as 60 -> rank 50 is in bucket 1
        (0.5, [Bucket(10, 60), Bucket(100, 55), Bucket(math.inf, 100)], 10 * 50 / 60),
    ],
)
def test_histogram_quantile(quantile, buckets, expected):
    result = histogram_quantile(quantile, buckets)
    if expected is None:
        assert result is None
    else:
        assert result == pytest.approx(expected)


def series(service: str, values: list[float | None]) -> AlignedSeries:
    return AlignedSeries(labels={"service": service}, values=values)


def test_sum_skips_missing_samples():
    inputs = [
        series("a", [1.0, None, None]),
        series("a", [2.0, 3.0, None]),
        series("b", [None, 1.0, None]),
    ]
    assert sum_by_labels(inputs, ["service"], 3) == [
        series("a", [3.0, 3.0, None]),  # last instant: nobody had a sample
        series("b", [None, 1.0, None]),
    ]
    assert sum_by_labels(inputs, [], 3) == [AlignedSeries(labels={}, values=[3.0, 4.0, None])]


def test_error_ratio():
    errors = [series("a", [None, 1.0, 0.0])]
    totals = [series("a", [2.0, 4.0, 0.0]), series("b", [1.0, None, 1.0])]
    assert error_ratio(errors, totals) == [
        series("a", [0.0, 0.25, None]),  # no error sample -> 0; zero traffic -> None
        series("b", [0.0, None, 0.0]),  # no error series at all -> 0 where there is traffic
    ]
