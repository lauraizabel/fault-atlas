"use client";

import { useEffect, useRef } from "react";
import type { InvestigationRun, Strategy } from "@/lib/data/types";
import type { ReplayStatus } from "@/hooks/use-replay";
import { ms, usd } from "@/lib/format";
import { ReasoningStep } from "./reasoning-step";
import { RootCauseCard } from "./root-cause-card";

export function InvestigationPanel({
  run,
  strategy,
  revealed,
  status,
  selectedStep,
  onSelectStep,
  onEvidence,
}: {
  run: InvestigationRun | undefined;
  strategy: Strategy;
  revealed: number;
  status: ReplayStatus;
  selectedStep: string | null;
  onSelectStep: (id: string | null) => void;
  onEvidence: (id: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const running = status === "running";
  const complete = !!run && revealed >= run.steps.length;

  // Follow the newest step while running; jump to the answer when done.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (running) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    else if (status === "complete") el.scrollTo({ top: 0, behavior: "smooth" });
  }, [revealed, running, status]);

  const progress = run ? Math.min(1, (revealed + (running ? 0.5 : 0)) / run.steps.length) : 0;
  const statusText = running ? "Investigating" : status === "paused" ? "Paused" : complete ? "Done" : "Ready";

  return (
    <aside className="flex h-full w-[420px] shrink-0 flex-col border-l bg-surface-1">
      <header className="px-5 pt-4 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[14px] font-semibold">{strategy.name}</h2>
          <span className={running ? "text-[12.5px] text-amber" : complete ? "text-[12.5px] text-ok" : "text-[12.5px] text-subtle"}>
            {statusText}
          </span>
        </div>
        <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-amber transition-[width] duration-700 ease-out"
            style={{ width: `${progress * 100}%`, background: complete ? "var(--ok)" : undefined }}
          />
        </div>
      </header>

      {!run ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-10 text-center">
          <p className="text-[14px] font-medium">Not recorded yet</p>
          <p className="text-[13px] text-muted-foreground">
            This investigator hasn’t been run on this incident. Pick another investigator to watch a replay.
          </p>
        </div>
      ) : (
        <>
          <div ref={listRef} className="flex-1 overflow-y-auto px-4 pb-6">
            {complete && (
              <div className="mb-5">
                <RootCauseCard rootCause={run.rootCause} runId={run.id} />
                <div className="mt-5 mb-1 px-1 text-[12px] text-subtle">How it got there</div>
              </div>
            )}
            {revealed === 0 && !running ? (
              <p className="px-1 pt-2 text-[13.5px] text-muted-foreground">
                Press <span className="text-foreground">Run investigation</span> to watch the investigator work through this incident.
              </p>
            ) : (
              <ol className="flex flex-col gap-1">
                {run.steps.slice(0, Math.min(run.steps.length, revealed + (running ? 1 : 0))).map((s, i, arr) => (
                  <ReasoningStep
                    key={`${run.id}-${s.id}`}
                    step={s}
                    state={i < revealed ? "done" : "running"}
                    selected={selectedStep === s.id}
                    onSelect={() => onSelectStep(selectedStep === s.id ? null : s.id)}
                    onEvidence={onEvidence}
                    isLast={i === arr.length - 1}
                  />
                ))}
              </ol>
            )}
          </div>
          {complete && (
            <footer className="flex items-center gap-4 border-t px-5 py-3 text-[12.5px] text-muted-foreground">
              <span>
                <span className="text-foreground tabular">{ms(run.totals.durationMs)}</span> to diagnose
              </span>
              <span>
                <span className="text-foreground tabular">{run.totals.toolCalls}</span> checks
              </span>
              <span>
                <span className="text-foreground tabular">{usd(run.totals.costUsd)}</span> cost
              </span>
            </footer>
          )}
        </>
      )}
    </aside>
  );
}
