#!/usr/bin/env bash
# Export raw telemetry for a UTC window from the three backends (direct loopback ports,
# never through the frontend proxy, to avoid creating proxy spans).
#
# Usage: experiments/capture.sh <out_dir> <start_iso_utc> <end_iso_utc>
# Output is RAW and UNSANITIZED: keep it under captures/ (gitignored).
set -euo pipefail

OUT=${1:?out dir}; START=${2:?start}; END=${3:?end}
PROM=http://127.0.0.1:9090/api/v1
JAEGER=http://127.0.0.1:16686/jaeger/ui/api
OPENSEARCH=http://127.0.0.1:9200
STEP=30s   # metrics arrive every 60s; 30s step keeps every sample visible

mkdir -p "$OUT/metrics" "$OUT/traces" "$OUT/logs"
s=$(date -u -d "$START" +%s); e=$(date -u -d "$END" +%s)

# name|PromQL. Windows >= 2m because samples are 60s apart.
QUERIES=(
  "checkout_charge_calls_by_status|sum by (status_code) (rate(traces_span_metrics_calls_total{service_name=\"checkout\",span_name=\"oteldemo.PaymentService/Charge\"}[2m]))"
  "payment_charge_server_calls_by_status|sum by (status_code) (rate(traces_span_metrics_calls_total{service_name=\"payment\",span_kind=\"SPAN_KIND_SERVER\"}[2m]))"
  "checkout_placeorder_server_by_status|sum by (status_code) (rate(traces_span_metrics_calls_total{service_name=\"checkout\",span_kind=\"SPAN_KIND_SERVER\"}[2m]))"
  "frontend_server_errors_by_span|sum by (span_name) (rate(traces_span_metrics_calls_total{service_name=\"frontend\",span_kind=\"SPAN_KIND_SERVER\",status_code=\"STATUS_CODE_ERROR\"}[2m]))"
  "proxy_server_errors|sum(rate(traces_span_metrics_calls_total{service_name=\"frontend-proxy\",span_kind=\"SPAN_KIND_SERVER\",status_code=\"STATUS_CODE_ERROR\"}[2m]))"
  "server_p50_ms_by_service|histogram_quantile(0.5, sum by (le, service_name) (rate(traces_span_metrics_duration_milliseconds_bucket{span_kind=\"SPAN_KIND_SERVER\",service_name=~\"checkout|payment|frontend|product-catalog\"}[2m])))"
)
for entry in "${QUERIES[@]}"; do
  name=${entry%%|*}; query=${entry#*|}
  curl -sf "$PROM/query_range" --data-urlencode "query=$query" \
    --data-urlencode "start=$s" --data-urlencode "end=$e" --data-urlencode "step=$STEP" \
    | jq --arg q "$query" '{query: $q, result: .data.result}' > "$OUT/metrics/$name.json"
done

# Jaeger search: limit is per request; this is a sample, not every trace in the window.
for svc in checkout payment; do
  curl -sf "$JAEGER/traces?service=$svc&limit=200&start=${s}000000&end=${e}000000" \
    > "$OUT/traces/$svc.json"
done

# OpenSearch: logs for the services on the checkout path.
jq -n --arg s "$START" --arg e "$END" '{
  size: 2000,
  sort: [{"@timestamp": "asc"}],
  query: {bool: {filter: [
    {range: {"@timestamp": {gte: $s, lte: $e}}},
    {terms: {"resource.service.name.keyword": ["checkout", "payment", "frontend"]}}
  ]}}
}' | curl -sf "$OPENSEARCH/otel-logs-*/_search" -H 'Content-Type: application/json' -d @- \
  > "$OUT/logs/checkout_payment_frontend.json"

echo "captured $START .. $END -> $OUT"
echo "  traces: checkout=$(jq '.data|length' "$OUT/traces/checkout.json") payment=$(jq '.data|length' "$OUT/traces/payment.json")"
echo "  logs:   $(jq '.hits.hits|length' "$OUT/logs/checkout_payment_frontend.json") (total $(jq '.hits.total.value' "$OUT/logs/checkout_payment_frontend.json"))"
