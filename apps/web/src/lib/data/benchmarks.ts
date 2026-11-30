/** Sample benchmark aggregates — illustrative, not measured. */

/** Categorical colours per strategy, fixed by entity (validated for dark surface, CVD-safe). */
export const STRATEGY_COLOR: Record<string, string> = {
  "tool-loop-runbooks": "#cf7d24",
  "tool-loop": "#1b92c2",
  snapshot: "#7a4aba",
};

export const STRATEGY_ORDER = ["tool-loop-runbooks", "tool-loop", "snapshot"] as const;

export interface BenchRow {
  scenario: string;
  strategy: (typeof STRATEGY_ORDER)[number];
  n: number;
  accuracy: number; // 0..1
  latencyP50: number; // s
  costUsd: number; // mean per run
  hallucination: number; // 0..1
}

export const SCENARIO_LABEL: Record<string, string> = {
  paymentUnreachable: "Checkout can’t reach payment",
  adHighCpu: "Ad service CPU saturation",
  recommendationCacheFailure: "Recommendation memory growth",
};

export const BENCH: BenchRow[] = [
  { scenario: "paymentUnreachable", strategy: "tool-loop-runbooks", n: 14, accuracy: 0.86, latencyP50: 16.9, costUsd: 0.183, hallucination: 0.04 },
  { scenario: "paymentUnreachable", strategy: "tool-loop", n: 16, accuracy: 0.81, latencyP50: 15.3, costUsd: 0.156, hallucination: 0.06 },
  { scenario: "paymentUnreachable", strategy: "snapshot", n: 12, accuracy: 0.25, latencyP50: 5.9, costUsd: 0.021, hallucination: 0.33 },

  { scenario: "adHighCpu", strategy: "tool-loop-runbooks", n: 13, accuracy: 0.69, latencyP50: 21.2, costUsd: 0.198, hallucination: 0.08 },
  { scenario: "adHighCpu", strategy: "tool-loop", n: 13, accuracy: 0.54, latencyP50: 22.4, costUsd: 0.204, hallucination: 0.15 },
  { scenario: "adHighCpu", strategy: "snapshot", n: 16, accuracy: 0.5, latencyP50: 6.4, costUsd: 0.024, hallucination: 0.19 },

  { scenario: "recommendationCacheFailure", strategy: "tool-loop-runbooks", n: 13, accuracy: 0.77, latencyP50: 19.2, costUsd: 0.171, hallucination: 0.08 },
  { scenario: "recommendationCacheFailure", strategy: "tool-loop", n: 15, accuracy: 0.67, latencyP50: 18.0, costUsd: 0.149, hallucination: 0.07 },
  { scenario: "recommendationCacheFailure", strategy: "snapshot", n: 16, accuracy: 0.44, latencyP50: 6.1, costUsd: 0.022, hallucination: 0.31 },
];

/** Aggregate rows across scenarios, weighting by n. */
export function aggregate(rows: BenchRow[]) {
  return STRATEGY_ORDER.map((strategy) => {
    const rs = rows.filter((r) => r.strategy === strategy);
    const n = rs.reduce((a, r) => a + r.n, 0);
    const w = (k: keyof Pick<BenchRow, "accuracy" | "latencyP50" | "costUsd" | "hallucination">) =>
      n ? rs.reduce((a, r) => a + r[k] * r.n, 0) / n : 0;
    return { strategy, n, accuracy: w("accuracy"), latencyP50: w("latencyP50"), costUsd: w("costUsd"), hallucination: w("hallucination") };
  });
}
