/** Sample overview data — illustrative, not measured. */

export const KPIS = [
  { id: "runs", label: "Runs recorded", value: "128", delta: "+18 this week", trend: [4, 6, 5, 9, 7, 11, 14, 12, 16, 18], tone: "neutral" as const },
  { id: "acc", label: "Root-cause accuracy", value: "71%", delta: "+6 pts vs last week", trend: [52, 55, 58, 57, 61, 63, 64, 66, 69, 71], tone: "up" as const, hint: "Tool-loop strategies, n = 84" },
  { id: "ttd", label: "Median time to diagnosis", value: "14.8s", delta: "−2.1s", trend: [22, 21, 20, 19, 19, 18, 17, 16, 15.5, 14.8], tone: "up" as const },
  { id: "cost", label: "Mean cost / run", value: "$0.142", delta: "+$0.011", trend: [0.11, 0.12, 0.12, 0.13, 0.12, 0.13, 0.14, 0.13, 0.14, 0.142], tone: "down" as const },
];

export type Outcome = "correct" | "partial" | "wrong" | "abstained";

export const RECENT_INVESTIGATIONS: {
  id: string;
  incident: string;
  scenario: string;
  strategy: string;
  outcome: Outcome;
  confidence: number;
  duration: string;
  cost: string;
  when: string;
}[] = [
  { id: "run-c40d17", incident: "inc-0142", scenario: "paymentUnreachable", strategy: "Tool loop + runbooks", outcome: "correct", confidence: 0.9, duration: "16.9s", cost: "$0.183", when: "4m ago" },
  { id: "run-7f3a2c", incident: "inc-0142", scenario: "paymentUnreachable", strategy: "Tool-loop investigator", outcome: "correct", confidence: 0.86, duration: "15.3s", cost: "$0.156", when: "5m ago" },
  { id: "run-2b91e0", incident: "inc-0142", scenario: "paymentUnreachable", strategy: "Snapshot baseline", outcome: "wrong", confidence: 0.61, duration: "5.9s", cost: "$0.021", when: "6m ago" },
  { id: "run-91aa04", incident: "inc-0139", scenario: "adHighCpu", strategy: "Tool-loop investigator", outcome: "partial", confidence: 0.58, duration: "22.4s", cost: "$0.204", when: "1d ago" },
  { id: "run-0d55b2", incident: "ctl-0007", scenario: "no-fault control", strategy: "Tool-loop investigator", outcome: "abstained", confidence: 0.12, duration: "11.0s", cost: "$0.097", when: "1d ago" },
  { id: "run-6e0c19", incident: "inc-0131", scenario: "recommendationCacheFailure", strategy: "Tool loop + runbooks", outcome: "correct", confidence: 0.77, duration: "19.2s", cost: "$0.171", when: "2d ago" },
];
