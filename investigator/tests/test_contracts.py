"""The contract rejects bad requests before any backend runs."""

from datetime import datetime, timedelta

import pytest
from builders import WINDOW_START
from pydantic import ValidationError

from fault_atlas.metrics.contracts import MetricsQuery


def make_query(**overrides) -> MetricsQuery:
    """Validate a query as the model would send it: a plain JSON-like dict."""
    request = {
        "signal": "request_rate",
        "start": WINDOW_START,
        "end": WINDOW_START + timedelta(minutes=10),
    }
    return MetricsQuery.model_validate(request | overrides)


def test_defaults():
    query = make_query()
    assert query.span_kind == "server"
    assert query.group_by == ["service"]


@pytest.mark.parametrize(
    ("overrides", "expected_error"),
    [
        ({"end": WINDOW_START}, "end must be after start"),
        ({"end": WINDOW_START + timedelta(hours=3)}, "longer than"),
        ({"signal": "latency_p95", "group_by": ["status"]}, "only applies to request_rate"),
        ({"group_by": ["service", "service"]}, "duplicates"),
        ({"service": "Checkout; drop"}, "pattern"),
        ({"promql": "up"}, "Extra inputs"),
        ({"signal": "cpu"}, "Input should be"),
        ({"start": datetime(2026, 11, 30, 2, 0)}, "timezone"),
    ],
)
def test_rejects_invalid_requests(overrides, expected_error):
    with pytest.raises(ValidationError, match=expected_error):
        make_query(**overrides)


def test_json_schema_is_what_the_model_will_see():
    schema = MetricsQuery.model_json_schema()
    assert "15000" in schema["properties"]["signal"]["description"]
    assert "promql" not in schema["properties"]
    assert schema["additionalProperties"] is False
