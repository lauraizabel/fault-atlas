"use client";

import { useEffect, useState } from "react";
import type { ServiceMetrics } from "@/lib/data/types";

/** Small client-side drift so health readouts feel live. Deterministic on first render. */
export function useLiveJitter(metrics: Record<string, ServiceMetrics>, intervalMs = 2200) {
  const [state, setState] = useState(metrics);
  const [prev, setPrev] = useState(metrics);
  if (prev !== metrics) {
    setPrev(metrics);
    setState(metrics);
  }

  useEffect(() => {
    const id = setInterval(() => {
      const j = () => 1 + (Math.random() - 0.5) * 0.08;
      setState(
        Object.fromEntries(
          Object.entries(metrics).map(([k, m]) => [
            k,
            { ...m, rps: +(m.rps * j()).toFixed(2), p95: Math.round(m.p95 * j()), errorRate: Math.min(1, m.errorRate * j()) },
          ]),
        ),
      );
    }, intervalMs);
    return () => clearInterval(id);
  }, [metrics, intervalMs]);

  return state;
}
