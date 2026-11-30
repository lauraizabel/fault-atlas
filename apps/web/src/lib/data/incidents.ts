import { BASE_DEPENDENCIES } from "./topology";
import type { Dependency, Health, Incident, ServiceMetrics } from "./types";

const m = (health: Health, rps: number, errorRate: number, p95: number): ServiceMetrics => ({
  health,
  rps,
  errorRate,
  p95,
});

const healthyMetrics: Record<string, ServiceMetrics> = {
  "load-generator": m("ok", 0.8, 0, 0),
  "frontend-proxy": m("ok", 7.2, 0.002, 96),
  frontend: m("ok", 6.8, 0.003, 140),
  ad: m("ok", 1.1, 0, 18),
  recommendation: m("ok", 1.4, 0, 42),
  cart: m("ok", 2.3, 0, 9),
  currency: m("ok", 3.9, 0, 3),
  checkout: m("ok", 0.21, 0, 610),
  shipping: m("ok", 0.6, 0, 24),
  "product-catalog": m("warn", 1.8, 0, 2090),
  "valkey-cart": m("ok", 4.1, 0, 1),
  "bad-address": m("unknown", 0, 0, 0),
  payment: m("ok", 0.21, 0, 48),
  email: m("ok", 0.21, 0, 31),
  quote: m("ok", 0.6, 0, 12),
};

function deps(overrides: Record<string, Partial<Dependency>>): Dependency[] {
  return BASE_DEPENDENCIES.map((d) => ({
    ...d,
    health: "ok" as Health,
    rps: 1,
    ...overrides[d.id],
  }));
}

export const INCIDENTS: Incident[] = [
  {
    id: "inc-0142",
    scenario: "paymentUnreachable",
    title: "Checkout requests failing",
    alert:
      "Elevated 5xx on POST /api/checkout at frontend (38% over 5m). Users report orders not completing.",
    window: { start: "2026-11-29T22:10:00Z", end: "2026-11-29T22:25:00Z" },
    severity: "sev2",
    metrics: {
      ...healthyMetrics,
      "frontend-proxy": m("warn", 7.1, 0.041, 180),
      frontend: m("warn", 6.7, 0.058, 2400),
      checkout: m("crit", 0.22, 0.97, 2010),
      payment: m("ok", 0, 0, 0),
      email: m("ok", 0, 0, 0),
    },
    dependencies: deps({
      "fe-co": { health: "crit", rps: 0.22 },
      "co-pay": { health: "warn", rps: 0 },
      "co-bad": { health: "crit", rps: 0.22 },
      "co-email": { rps: 0 },
    }),
  },
  {
    id: "inc-0139",
    scenario: "adHighCpu",
    title: "Ad latency regression",
    alert: "p95 latency of oteldemo.AdService/GetAds above 400ms for 10m.",
    window: { start: "2026-11-28T16:02:00Z", end: "2026-11-28T16:20:00Z" },
    severity: "sev3",
    metrics: { ...healthyMetrics, ad: m("warn", 1.0, 0.01, 640), frontend: m("ok", 6.6, 0.004, 310) },
    dependencies: deps({ "fe-ad": { health: "warn" } }),
  },
  {
    id: "inc-0131",
    scenario: "recommendationCacheFailure",
    title: "Recommendation memory growth",
    alert: "recommendation container memory above 85% of limit and rising.",
    window: { start: "2026-11-27T09:40:00Z", end: "2026-11-27T10:05:00Z" },
    severity: "sev3",
    metrics: { ...healthyMetrics, recommendation: m("warn", 1.3, 0.02, 380) },
    dependencies: deps({ "fe-rec": { health: "warn" } }),
  },
];

export const getIncident = (id: string) => INCIDENTS.find((i) => i.id === id) ?? INCIDENTS[0];
