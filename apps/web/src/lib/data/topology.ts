import type { Dependency, Service } from "./types";

/**
 * Service graph of the OpenTelemetry Astronomy Shop (minimal deployment),
 * laid out left → right by request depth.
 */
export const SERVICES: Service[] = [
  { id: "load-generator", name: "load-generator", kind: "external", lang: "python", x: 0, y: 300 },
  { id: "frontend-proxy", name: "frontend-proxy", kind: "edge", lang: "envoy", x: 250, y: 300 },
  { id: "frontend", name: "frontend", kind: "service", lang: "ts", x: 500, y: 300 },

  { id: "ad", name: "ad", kind: "service", lang: "java", x: 770, y: 10 },
  { id: "recommendation", name: "recommendation", kind: "service", lang: "python", x: 770, y: 100 },
  { id: "cart", name: "cart", kind: "service", lang: ".net", x: 770, y: 190 },
  { id: "currency", name: "currency", kind: "service", lang: "c++", x: 770, y: 280 },
  { id: "checkout", name: "checkout", kind: "service", lang: "go", x: 770, y: 395 },
  { id: "shipping", name: "shipping", kind: "service", lang: "rust", x: 770, y: 520 },

  { id: "product-catalog", name: "product-catalog", kind: "service", lang: "go", x: 1040, y: 60 },
  { id: "valkey-cart", name: "valkey-cart", kind: "datastore", lang: "valkey", x: 1040, y: 170 },
  { id: "bad-address", name: "badAddress:50051", kind: "external", x: 1040, y: 262 },
  { id: "payment", name: "payment", kind: "service", lang: "js", x: 1040, y: 350 },
  { id: "email", name: "email", kind: "service", lang: "ruby", x: 1040, y: 440 },
  { id: "quote", name: "quote", kind: "service", lang: "php", x: 1040, y: 560 },
];

/** Services hidden until an investigation step reveals them */
export const HIDDEN_UNTIL_DISCOVERED = new Set(["bad-address"]);

export const BASE_DEPENDENCIES: (Omit<Dependency, "health" | "rps"> & {
  sourceHandle?: string;
  targetHandle?: string;
})[] = [
  { id: "lg-fp", source: "load-generator", target: "frontend-proxy", protocol: "http" },
  { id: "fp-fe", source: "frontend-proxy", target: "frontend", protocol: "http" },
  { id: "fe-ad", source: "frontend", target: "ad", protocol: "grpc" },
  { id: "fe-rec", source: "frontend", target: "recommendation", protocol: "grpc" },
  { id: "fe-cart", source: "frontend", target: "cart", protocol: "grpc" },
  { id: "fe-cur", source: "frontend", target: "currency", protocol: "grpc" },
  { id: "fe-co", source: "frontend", target: "checkout", protocol: "grpc" },
  { id: "fe-ship", source: "frontend", target: "shipping", protocol: "http" },
  { id: "rec-pc", source: "recommendation", target: "product-catalog", protocol: "grpc" },
  { id: "cart-vk", source: "cart", target: "valkey-cart", protocol: "redis" },
  { id: "co-pay", source: "checkout", target: "payment", protocol: "grpc" },
  { id: "co-bad", source: "checkout", target: "bad-address", protocol: "grpc" },
  { id: "co-email", source: "checkout", target: "email", protocol: "http" },
  { id: "co-ship", source: "checkout", target: "shipping", protocol: "http", sourceHandle: "s-bottom", targetHandle: "t-top" },
  { id: "ship-q", source: "shipping", target: "quote", protocol: "http" },
];
