import type { Strategy } from "./types";

export const STRATEGIES: Strategy[] = [
  {
    id: "tool-loop",
    name: "Tool-loop investigator",
    description: "Retrieves metrics, traces and logs on demand through read-only tools.",
    model: "claude-sonnet-5-5",
    promptVersion: "inv-v0.4",
    tools: ["list_services", "query_metrics", "search_traces", "search_logs", "get_deployments"],
    budget: { toolCalls: 12, tokens: 80_000, seconds: 120 },
  },
  {
    id: "tool-loop-runbooks",
    name: "Tool loop + runbooks",
    description: "Tool loop with retrieval over service runbooks before hypothesising.",
    model: "claude-sonnet-5-5",
    promptVersion: "inv-v0.4-rb",
    tools: ["list_services", "query_metrics", "search_traces", "search_logs", "search_runbooks"],
    budget: { toolCalls: 14, tokens: 100_000, seconds: 150 },
  },
  {
    id: "snapshot",
    name: "Snapshot baseline",
    description: "Single call over a bounded telemetry snapshot. No tools.",
    model: "claude-haiku-5-5",
    promptVersion: "snap-v0.2",
    tools: [],
    budget: { toolCalls: 0, tokens: 40_000, seconds: 30 },
  },
];

export const getStrategy = (id: string) => STRATEGIES.find((s) => s.id === id) ?? STRATEGIES[0];
