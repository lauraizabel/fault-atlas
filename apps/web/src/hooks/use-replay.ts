"use client";

import { useCallback, useEffect, useState } from "react";
import type { InvestigationStep } from "@/lib/data/types";

export type ReplayStatus = "idle" | "running" | "paused" | "complete";

/**
 * Step clock for an investigation replay.
 * `revealed` = number of steps fully visible; while running, steps[revealed]
 * is the one in flight.
 */
export function useReplay(steps: InvestigationStep[]) {
  const [revealed, setRevealed] = useState(steps.length);
  const [status, setStatus] = useState<ReplayStatus>("complete");
  const [speed, setSpeed] = useState(1);
  const [prevSteps, setPrevSteps] = useState(steps);

  // Reset when the run changes (adjust state during render, per React docs)
  if (prevSteps !== steps) {
    setPrevSteps(steps);
    setRevealed(steps.length);
    setStatus("complete");
  }

  useEffect(() => {
    if (status !== "running") return;
    if (revealed >= steps.length) {
      const t = setTimeout(() => setStatus("complete"), 0);
      return () => clearTimeout(t);
    }
    // Real durations are compressed into a readable rhythm.
    const d = Math.min(3200, Math.max(1700, steps[revealed].durationMs * 0.5)) / speed;
    const t = setTimeout(() => setRevealed((r) => r + 1), d);
    return () => clearTimeout(t);
  }, [status, revealed, steps, speed]);

  const run = useCallback(() => {
    setRevealed(0);
    setStatus("running");
  }, []);
  const pause = useCallback(() => setStatus((s) => (s === "running" ? "paused" : s)), []);
  const resume = useCallback(() => setStatus((s) => (s === "paused" ? "running" : s)), []);
  const seek = useCallback(
    (n: number) => {
      const clamped = Math.max(0, Math.min(steps.length, n));
      setRevealed(clamped);
      setStatus(clamped >= steps.length ? "complete" : "paused");
    },
    [steps.length],
  );

  return { revealed, status, speed, setSpeed, run, pause, resume, seek };
}
