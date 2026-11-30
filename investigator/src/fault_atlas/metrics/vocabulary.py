"""Translation between the public vocabulary (what the model sees) and Prometheus labels.

The model talks about "service", "operation", "server", "error". The span-metrics
connector stores "service_name", "span_name", "SPAN_KIND_SERVER", "STATUS_CODE_ERROR".
Keeping that mapping here means nothing else needs to know both spellings.
"""

from fault_atlas.metrics.contracts import GroupBy, SpanKind

PROMETHEUS_SPAN_KIND: dict[SpanKind, str] = {
    SpanKind.SERVER: "SPAN_KIND_SERVER",
    SpanKind.CLIENT: "SPAN_KIND_CLIENT",
    SpanKind.INTERNAL: "SPAN_KIND_INTERNAL",
}

PROMETHEUS_LABEL: dict[GroupBy, str] = {
    GroupBy.SERVICE: "service_name",
    GroupBy.OPERATION: "span_name",
    GroupBy.STATUS: "status_code",
}

PROMETHEUS_ERROR_STATUS = "STATUS_CODE_ERROR"

_PUBLIC_LABEL = {prometheus: public.value for public, prometheus in PROMETHEUS_LABEL.items()}
_PUBLIC_STATUS = {
    "STATUS_CODE_OK": "ok",
    "STATUS_CODE_ERROR": "error",
    "STATUS_CODE_UNSET": "unset",
}


def to_public_labels(prometheus_labels: dict[str, str]) -> dict[str, str]:
    """{"service_name": "checkout", "status_code": "STATUS_CODE_ERROR"}
    -> {"service": "checkout", "status": "error"}"""
    public: dict[str, str] = {}
    for name, value in prometheus_labels.items():
        if name == "status_code":
            value = _PUBLIC_STATUS.get(value, value)
        public[_PUBLIC_LABEL[name]] = value
    return public
