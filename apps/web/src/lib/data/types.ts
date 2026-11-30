export type Health = "ok" | "warn" | "crit" | "unknown";

export type ServiceKind = "edge" | "service" | "datastore" | "queue" | "external";

export interface Service {
  id: string;
  name: string;
  kind: ServiceKind;
  lang?: string;
  /** Layout position in the topology canvas */
  x: number;
  y: number;
}

export interface ServiceMetrics {
  health: Health;
  rps: number;
  errorRate: number; // 0..1
  p95: number; // ms
}

export interface Dependency {
  id: string;
  source: string;
  target: string;
  protocol: "http" | "grpc" | "kafka" | "redis" | "sql";
  health: Health;
  rps: number;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface Incident {
  id: string;
  scenario: string;
  title: string;
  alert: string;
  window: { start: string; end: string };
  severity: "sev1" | "sev2" | "sev3";
  /** Live service metrics during the incident window */
  metrics: Record<string, ServiceMetrics>;
  dependencies: Dependency[];
}

export interface Strategy {
  id: string;
  name: string;
  description: string;
  model: string;
  promptVersion: string;
  tools: string[];
  budget: { toolCalls: number; tokens: number; seconds: number };
}

export type StepKind = "plan" | "tool" | "observation" | "hypothesis" | "conclusion";

export interface InvestigationStep {
  id: string;
  kind: StepKind;
  title: string;
  /** Plain-language narration shown by default */
  say: string;
  /** Offset from run start, ms */
  at: number;
  durationMs: number;
  tokens: number;
  body?: string;
  tool?: { name: string; args: Record<string, string | number> };
  result?: string;
  evidenceIds?: string[];
  /** Services this step touches — highlighted in the topology */
  focus?: string[];
  hypotheses?: { label: string; p: number }[];
}

export interface RootCause {
  statement: string;
  service: string;
  confidence: number;
  category: string;
  evidence: string[];
  notCause: string;
}

export interface InvestigationRun {
  id: string;
  incidentId: string;
  strategyId: string;
  startedAt: string;
  steps: InvestigationStep[];
  rootCause: RootCause;
  totals: { inputTokens: number; outputTokens: number; costUsd: number; durationMs: number; toolCalls: number };
}
