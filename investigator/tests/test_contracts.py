from datetime import datetime, timedelta

import pytest
from pydantic import ValidationError

from conftest import T0
from fault_atlas.metrics.contracts import MetricsQuery


def q(**kw):
    base = dict(signal="request_rate", start=T0, end=T0 + timedelta(minutes=10))
    return MetricsQuery.model_validate(base | kw)


def test_defaults():
    m = q()
    assert m.span_kind == "server" and m.group_by == ["service"]


@pytest.mark.parametrize(
    "kw, msg",
    [
        ({"end": T0}, "end must be after start"),
        ({"end": T0 + timedelta(hours=3)}, "longer than"),
        ({"signal": "latency_p95", "group_by": ["status"]}, "only applies to request_rate"),
        ({"group_by": ["service", "service"]}, "duplicates"),
        ({"service": "Checkout; drop"}, "pattern"),
        ({"promql": "up"}, "Extra inputs"),
        ({"signal": "cpu"}, "Input should be"),
        ({"start": datetime(2026, 11, 30, 2, 0)}, "timezone"),
    ],
)
def test_rejects(kw, msg):
    with pytest.raises(ValidationError, match=msg):
        q(**kw)


def test_schema_carries_descriptions():
    # This JSON Schema is what the model will receive as the tool definition.
    schema = MetricsQuery.model_json_schema()
    assert "15000" in schema["properties"]["signal"]["description"]
    assert "promql" not in schema["properties"]
    assert schema["additionalProperties"] is False
