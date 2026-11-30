import pytest

from fault_atlas.backends.base import RawSeries
from fault_atlas.metrics.aggregate import histogram_quantile, ratio, sum_by

INF = float("inf")


@pytest.mark.parametrize(
    "q, buckets, expected",
    [
        (0.5, [(10, 50), (100, 90), (INF, 100)], 10.0),        # rank 50 = top of bucket 1
        (0.7, [(10, 50), (100, 90), (INF, 100)], 55.0),        # 10 + 90 * (20/40)
        (0.25, [(10, 50), (100, 90), (INF, 100)], 5.0),        # 0 + 10 * (25/50)
        (0.95, [(10, 50), (100, 90), (INF, 100)], 100.0),      # rank in +Inf -> top finite
        (0.5, [(INF, 100), (10, 50), (100, 90)], 10.0),        # order does not matter
        (0.5, [(10, 0), (INF, 0)], None),                      # no observations -> NaN
        (0.5, [(10, 5), (100, 9)], None),                      # no +Inf bucket -> NaN
        (0.5, [(10, 60), (100, 55), (INF, 100)], 10 * 50 / 60),  # non-monotonic is fixed up
    ],
)
def test_histogram_quantile(q, buckets, expected):
    got = histogram_quantile(q, buckets)
    assert got == (pytest.approx(expected) if expected is not None else None)


def test_sum_by_skips_missing_samples():
    series = [
        RawSeries(labels={"svc": "a"}, values=[1.0, None, None]),
        RawSeries(labels={"svc": "a"}, values=[2.0, 3.0, None]),
        RawSeries(labels={"svc": "b"}, values=[None, 1.0, None]),
    ]
    assert sum_by(series, ["svc"], 3) == {("a",): [3.0, 3.0, None], ("b",): [None, 1.0, None]}
    assert sum_by(series, [], 3) == {(): [3.0, 4.0, None]}


def test_ratio():
    errs = {("a",): [None, 1.0, 0.0]}
    total = {("a",): [2.0, 4.0, 0.0], ("b",): [1.0, None, 1.0]}
    assert ratio(errs, total) == {("a",): [0.0, 0.25, None], ("b",): [0.0, None, 0.0]}
