"""pytest fixtures. A test receives a fixture by naming it as a parameter
(dependency injection by name): `def test_x(fake_prometheus): ...`."""

import pytest
from builders import NO_SAMPLE, FakePrometheus, latency_buckets, span_calls


@pytest.fixture
def fake_prometheus() -> FakePrometheus:
    """A tiny incident. At the third instant half of checkout's orders fail.

    checkout server, PlaceOrder:  ok 1.0, 1.0, 0.5, 1.0   errors 0.0, -, 0.5, 0.0
    payment server, Charge:       ok 2.0 at every instant
    checkout client, Charge:      errors 9.0 at every instant (client side, kept apart)
    checkout latency:             50% of calls <= 10 ms, 90% <= 100 ms
    """
    calls = [
        span_calls("checkout", "PlaceOrder", [1.0, 1.0, 0.5, 1.0]),
        span_calls("checkout", "PlaceOrder", [0.0, NO_SAMPLE, 0.5, 0.0], status="error"),
        span_calls("payment", "Charge", [2.0, 2.0, 2.0, 2.0]),
        span_calls("checkout", "Charge", [9.0, 9.0, 9.0, 9.0], kind="client", status="error"),
    ]
    buckets = latency_buckets("checkout", "PlaceOrder", {"10": 0.5, "100": 0.9, "+Inf": 1.0})
    return FakePrometheus({"calls": calls, "duration_buckets": buckets})
