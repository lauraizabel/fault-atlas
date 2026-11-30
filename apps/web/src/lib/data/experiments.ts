export type ExperimentStatus = "in-progress" | "planned" | "concluded";

export interface Experiment {
  id: string;
  title: string;
  question: string;
  status: ExperimentStatus;
  hypothesis: string;
  setup: string[];
  findings: string[];
  nextSteps: string[];
  runs: number;
  updated: string;
}

/**
 * EXP-001 reflects the actual state in docs/experiments/001-payment-dependency.md.
 * EXP-002/003 are planned and have no findings.
 */
export const EXPERIMENTS: Experiment[] = [
  {
    id: "EXP-001",
    title: "Checkout → payment dependency",
    question: "Can an investigator tell a broken caller from a broken service?",
    status: "in-progress",
    hypothesis:
      "With tool access, the investigator will blame checkout’s misconfigured payment address instead of a payment outage, because payment shows no inbound traffic rather than failing traffic.",
    setup: [
      "OpenTelemetry Demo 3.1.0, minimal deployment, isolated on 127.0.0.1.",
      "Fault: paymentUnreachable flag. Checkout dials badAddress:50051; the payment service itself is untouched.",
      "Alert given to the investigator mentions only failed checkouts.",
      "Compare a snapshot baseline with a tool-loop investigator on the same evidence window.",
    ],
    findings: [
      "Healthy baseline captured. Log ↔ trace correlation works end to end.",
      "The baseline is not clean: product-catalog p50 is about 2.1s before any fault is injected.",
      "Fault injection has not been run yet.",
    ],
    nextSteps: [
      "Decide whether to fix or document the product-catalog latency before injecting.",
      "Inject the fault, capture the window, restore the flag.",
      "Run both investigators at least 10 times each and score them against ground truth.",
    ],
    runs: 0,
    updated: "2026-11-29",
  },
  {
    id: "EXP-002",
    title: "Runbook retrieval",
    question: "Do runbooks make the investigator more accurate, or just more confident?",
    status: "planned",
    hypothesis:
      "Retrieving the top-3 runbooks before forming hypotheses raises accuracy without raising the rate of unsupported claims.",
    setup: [
      "Same incidents as EXP-001 plus adHighCpu and recommendationCacheFailure.",
      "Tool-loop investigator with and without a search_runbooks tool.",
      "Score evidence support separately from root-cause accuracy.",
    ],
    findings: [],
    nextSteps: ["Write the first 6 runbooks.", "Wait for EXP-001 runs to establish the baseline."],
    runs: 0,
    updated: "2026-11-29",
  },
  {
    id: "EXP-003",
    title: "Abstention on healthy windows",
    question: "Will the investigator admit nothing is wrong?",
    status: "planned",
    hypothesis: "On no-fault control windows, investigators should report no root cause at least 90% of the time.",
    setup: [
      "Healthy control windows with normal traffic and no flags set.",
      "The alert text is identical to a real incident, so the investigator can’t tell from the prompt.",
    ],
    findings: [],
    nextSteps: ["Define what counts as a correct abstention.", "Record 20 control windows."],
    runs: 0,
    updated: "2026-11-29",
  },
];
