import type { Outcome } from "./overview";

/** Ground truth is revealed only after a run finishes. */
export const GROUND_TRUTH: Record<string, string> = {
  "inc-0142": "Checkout was configured to send payment calls to badAddress:50051. The payment service was never touched.",
};

export const EVIDENCE: Record<string, { kind: "metric" | "trace" | "log" | "deploy" | "runbook"; title: string; detail: string }> = {
  "ev-m1": { kind: "metric", title: "Checkout error ratio jumped to 97%", detail: "server_error_ratio by service, 22:10–22:25Z" },
  "ev-m2": { kind: "metric", title: "Payment received zero requests", detail: "payment server rps fell from 0.21/s to 0" },
  "ev-t1": { kind: "trace", title: "Failing checkout trace", detail: "chargeCard → PaymentService/Charge, server.address=badAddress, UNAVAILABLE" },
  "ev-t2": { kind: "trace", title: "19 more traces, same failure", detail: "20/20 sampled error traces stop at the same span" },
  "ev-l1": { kind: "log", title: "Checkout: name resolver produced zero addresses", detail: "412 matching lines in checkout, severity ERROR" },
  "ev-l2": { kind: "log", title: "Frontend: failed to charge card", detail: "POST /api/checkout 500 from frontend" },
  "ev-d1": { kind: "deploy", title: "No recent deployments", detail: "checkout and payment unchanged for 24h" },
  "ev-r1": { kind: "runbook", title: "Runbook: Checkout cannot reach payment", detail: "rb-checkout-payment, retrieval score 0.82" },
};

export const RUN_META: Record<string, { outcome: Outcome; remediation: string[]; when: string }> = {
  "run-7f3a2c": {
    outcome: "correct",
    when: "Nov 29, 22:14 UTC",
    remediation: [
      "Compare checkout’s effective payment address and runtime flags with the healthy baseline.",
      "Restore the correct payment address, then confirm checkout errors return to baseline.",
      "Don’t restart payment: it is healthy and only received no traffic.",
    ],
  },
  "run-c40d17": {
    outcome: "correct",
    when: "Nov 29, 22:15 UTC",
    remediation: [
      "Follow rb-checkout-payment step 3: check the resolved PAYMENT_ADDR inside checkout.",
      "Restore the correct address and watch the checkout error ratio for 5 minutes.",
    ],
  },
  "run-2b91e0": {
    outcome: "wrong",
    when: "Nov 29, 22:13 UTC",
    remediation: ["Restart the payment service.", "Check payment pod health and resource limits."],
  },
};
