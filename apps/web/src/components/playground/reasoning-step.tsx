"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Compass, Eye, FileCheck2, GitBranch, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvestigationStep, StepKind } from "@/lib/data/types";

const KIND: Record<StepKind, { verb: string; icon: React.ComponentType<{ className?: string }> }> = {
  plan: { verb: "Planning", icon: Compass },
  tool: { verb: "Checking", icon: Search },
  observation: { verb: "Noticing", icon: Eye },
  hypothesis: { verb: "Weighing options", icon: GitBranch },
  conclusion: { verb: "Concluding", icon: FileCheck2 },
};

/** Reveals text progressively while the agent is "speaking". */
function Typewriter({ text, active }: { text: string; active: boolean }) {
  const [n, setN] = useState(active ? 0 : text.length);
  useEffect(() => {
    if (!active) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      const t = setTimeout(() => setN(text.length), 0);
      return () => clearTimeout(t);
    }
    const id = setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 16);
    return () => clearInterval(id);
  }, [active, text]);
  const shown = active ? text.slice(0, n) : text;
  return (
    <>
      {shown}
      {active && n < text.length && <span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[2px] animate-pulse-soft bg-amber" />}
    </>
  );
}

function Details({ step, onEvidence }: { step: InvestigationStep; onEvidence: (id: string) => void }) {
  return (
    <div className="mt-2.5 flex flex-col gap-2 rounded-md bg-surface-0 p-3 shadow-[inset_0_0_0_1px_var(--border)]">
      {step.tool && (
        <code className="font-mono text-[11.5px] break-words text-muted-foreground">
          <span className="text-cyan">{step.tool.name}</span>(
          {Object.entries(step.tool.args)
            .map(([k, v]) => `${k}=${typeof v === "string" ? `"${v}"` : v}`)
            .join(", ")}
          )
        </code>
      )}
      {step.result && <p className="font-mono text-[11.5px] leading-relaxed text-foreground/80">{step.result}</p>}
      {step.body && !step.result && <p className="text-[12.5px] leading-relaxed text-muted-foreground">{step.body}</p>}
      {step.evidenceIds && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {step.evidenceIds.map((e) => (
            <button
              key={e}
              onClick={(ev) => {
                ev.stopPropagation();
                onEvidence(e);
              }}
              className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground transition-colors hover:bg-amber/15 hover:text-amber"
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReasoningStep({
  step,
  state,
  selected,
  onSelect,
  onEvidence,
  isLast,
}: {
  step: InvestigationStep;
  state: "done" | "running";
  selected: boolean;
  onSelect: () => void;
  onEvidence: (id: string) => void;
  isLast: boolean;
}) {
  const kind = KIND[step.kind];
  const Icon = kind.icon;
  const running = state === "running";
  const hasDetails = !!(step.tool || step.result || step.evidenceIds || (step.body && step.kind !== "plan"));

  return (
    <li className="relative animate-rise pl-8">
      {!isLast && <span className="absolute top-7 -bottom-1 left-[11px] w-px bg-border-strong" />}
      <span
        className={cn(
          "absolute top-2 left-0 flex size-6 items-center justify-center rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--border-strong)] transition-shadow",
          running && "shadow-[inset_0_0_0_1px_var(--amber),0_0_0_4px_oklch(0.78_0.135_62/0.12)]",
          step.kind === "conclusion" && !running && "bg-ok/15 shadow-none",
        )}
      >
        <Icon className={cn("size-3", running ? "text-amber" : step.kind === "conclusion" ? "text-ok" : "text-muted-foreground")} />
      </span>

      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
        className={cn(
          "cursor-pointer rounded-lg px-3 py-2 transition-colors duration-150",
          selected ? "bg-surface-2" : "hover:bg-surface-2/50",
        )}
      >
        <div className={cn("text-[12px]", running ? "text-amber" : "text-subtle")}>
          {running ? `${kind.verb}…` : step.title}
        </div>
        <p className="mt-0.5 text-[14px] leading-relaxed text-foreground/90">
          <Typewriter text={step.say} active={running} />
        </p>

        {step.hypotheses && !running && (
          <ul className="mt-2.5 flex flex-col gap-2">
            {step.hypotheses.map((h, i) => (
              <li key={h.label} className="flex flex-col gap-1">
                <div className="flex justify-between gap-3 text-[12.5px]">
                  <span className={i === 0 ? "text-foreground" : "text-muted-foreground"}>{h.label}</span>
                  <span className="text-muted-foreground tabular">{Math.round(h.p * 100)}%</span>
                </div>
                <span className="h-1 overflow-hidden rounded-full bg-surface-3">
                  <span
                    className={cn("block h-full rounded-full transition-[width] duration-700", i === 0 ? "bg-amber" : "bg-muted-foreground/40")}
                    style={{ width: `${h.p * 100}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}

        {hasDetails && !running && (
          <div className="mt-1.5 flex items-center gap-1 text-[12px] text-subtle">
            <ChevronRight className={cn("size-3 transition-transform", selected && "rotate-90")} />
            {selected ? "Hide details" : "Details"}
          </div>
        )}
        {selected && hasDetails && !running && <Details step={step} onEvidence={onEvidence} />}
      </div>
    </li>
  );
}
