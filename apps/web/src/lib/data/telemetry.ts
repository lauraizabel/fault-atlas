/** Sample telemetry for inc-0142 (paymentUnreachable). Illustrative values. */

export interface LogLine {
  id: string;
  ts: string;
  service: string;
  severity: "INFO" | "WARN" | "ERROR";
  body: string;
  traceId?: string;
  evidenceId?: string;
}

export const LOGS: LogLine[] = [
  { id: "l1", ts: "22:14:21.304", service: "checkout", severity: "ERROR", body: "failed to charge card: could not charge the card: rpc error: code = Unavailable desc = name resolver error: produced zero addresses", traceId: "9c1e4b07", evidenceId: "ev-l1" },
  { id: "l2", ts: "22:14:21.311", service: "frontend", severity: "ERROR", body: "POST /api/checkout 500 — PlaceOrder: failed to charge card", traceId: "9c1e4b07", evidenceId: "ev-l2" },
  { id: "l3", ts: "22:14:19.882", service: "checkout", severity: "WARN", body: "grpc: addrConn.createTransport failed to connect to {Addr: \"badAddress:50051\"}", traceId: "51ad0f2e" },
  { id: "l4", ts: "22:14:19.120", service: "cart", severity: "INFO", body: "GetCartAsync called with userId=4d1c…", traceId: "51ad0f2e" },
  { id: "l5", ts: "22:14:18.006", service: "checkout", severity: "ERROR", body: "failed to charge card: could not charge the card: rpc error: code = Unavailable", traceId: "e0b77a31" },
  { id: "l6", ts: "22:14:17.441", service: "product-catalog", severity: "INFO", body: "GetProduct id=OLJCESPC7Z served in 2071ms" },
  { id: "l7", ts: "22:14:16.930", service: "currency", severity: "INFO", body: "Convert USD→EUR ok" },
  { id: "l8", ts: "22:14:15.212", service: "frontend", severity: "ERROR", body: "POST /api/checkout 500 — PlaceOrder: failed to charge card", traceId: "e0b77a31" },
];

export interface Span {
  id: string;
  service: string;
  name: string;
  start: number; // ms from trace start
  duration: number;
  depth: number;
  status: "ok" | "error";
  note?: string;
}

export const FAILING_TRACE = {
  traceId: "9c1e4b07a2f0d8e1",
  root: "POST /api/checkout",
  durationMs: 2140,
  evidenceId: "ev-t1",
  spans: [
    { id: "a", service: "frontend-proxy", name: "ingress", start: 0, duration: 2140, depth: 0, status: "error" },
    { id: "b", service: "frontend", name: "POST /api/checkout", start: 4, duration: 2130, depth: 1, status: "error" },
    { id: "c", service: "checkout", name: "PlaceOrder", start: 12, duration: 2110, depth: 2, status: "error" },
    { id: "d", service: "cart", name: "GetCart", start: 18, duration: 9, depth: 3, status: "ok" },
    { id: "e", service: "product-catalog", name: "GetProduct", start: 30, duration: 61, depth: 3, status: "ok" },
    { id: "f", service: "currency", name: "Convert", start: 95, duration: 3, depth: 3, status: "ok" },
    { id: "g", service: "shipping", name: "GetQuote", start: 101, duration: 26, depth: 3, status: "ok" },
    { id: "h", service: "checkout", name: "chargeCard → PaymentService/Charge", start: 131, duration: 1985, depth: 3, status: "error", note: "server.address=badAddress · UNAVAILABLE" },
  ] satisfies Span[],
};

/** 30 points, one per 30s, covering the incident window */
function series(base: number, spikeFrom: number, spike: number, noise = 0.06) {
  return Array.from({ length: 30 }, (_, i) => {
    const v = i >= spikeFrom ? spike : base;
    const wobble = Math.sin(i * 1.7) * noise * v + Math.cos(i * 0.9) * noise * 0.5 * v;
    return Math.max(0, +(v + wobble).toFixed(3));
  });
}

export const METRIC_SERIES = [
  { id: "checkout.err", label: "checkout · error ratio", unit: "%", scale: 100, data: series(0.002, 8, 0.97, 0.02), health: "crit" as const, evidenceId: "ev-m1" },
  { id: "frontend.err", label: "frontend · error ratio", unit: "%", scale: 100, data: series(0.003, 8, 0.058), health: "warn" as const },
  { id: "payment.rps", label: "payment · server rps", unit: "/s", scale: 1, data: series(0.21, 8, 0, 0.1), health: "ok" as const, evidenceId: "ev-m2" },
  { id: "checkout.p95", label: "checkout · p95", unit: "ms", scale: 1, data: series(610, 8, 2010), health: "crit" as const },
];

export const DEPLOYMENTS = [
  { id: "d1", service: "product-catalog", version: "3.1.0", at: "2026-11-27 14:02", by: "compose", status: "ok" as const },
  { id: "d2", service: "checkout", version: "3.1.0", at: "2026-11-26 10:31", by: "compose", status: "ok" as const },
  { id: "d3", service: "payment", version: "3.1.0", at: "2026-11-26 10:31", by: "compose", status: "ok" as const },
  { id: "d4", service: "frontend", version: "3.1.0", at: "2026-11-26 10:30", by: "compose", status: "ok" as const },
];

export const RUNBOOKS = [
  { id: "rb-checkout-payment", title: "Checkout cannot reach payment", service: "checkout", score: 0.82, updated: "12d ago", steps: 6 },
  { id: "rb-grpc-unavailable", title: "gRPC UNAVAILABLE between services", service: "platform", score: 0.71, updated: "1mo ago", steps: 4 },
  { id: "rb-payment-restart", title: "Payment service restart procedure", service: "payment", score: 0.44, updated: "2mo ago", steps: 5 },
];
