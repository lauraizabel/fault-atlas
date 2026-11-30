import { Compass, Eye, FileCheck2, GitBranch, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvestigationRun, StepKind } from "@/lib/data/types";

const ICON: Record<StepKind, React.ComponentType<{ className?: string }>> = {
  plan: Compass,
  tool: Search,
  observation: Eye,
  hypothesis: GitBranch,
  conclusion: FileCheck2,
};

/** Investigation timeline with the tool calls inline, in the order they happened. */
export function RunTimeline({ run }: { run: InvestigationRun }) {
  return (
    <section>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">How it got there</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {run.steps.length} steps, {run.totals.toolCalls} of them queries against live telemetry.
      </p>

      <ol className="mt-6">
        {run.steps.map((s, i) => {
          const Icon = ICON[s.kind];
          const last = i === run.steps.length - 1;
          return (
            <li key={s.id} className="relative grid grid-cols-[52px_28px_1fr] gap-x-3 pb-6">
              <span className="pt-1 text-right font-mono text-[11.5px] text-subtle tabular">
                {(s.at / 1000).toFixed(1)}s
              </span>
              <span className="relative flex justify-center">
                {!last && <span className="absolute top-7 -bottom-6 w-px bg-border-strong" />}
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--border-strong)]",
                    s.kind === "conclusion" && "bg-ok/15 shadow-none",
                  )}
                >
                  <Icon className={cn("size-3", s.kind === "conclusion" ? "text-ok" : "text-muted-foreground")} />
                </span>
              </span>
              <div className="min-w-0 pt-0.5">
                <div className="text-[12.5px] text-subtle">{s.title}</div>
                <p className="mt-0.5 text-[14px] leading-relaxed">{s.say}</p>
                {s.tool && (
                  <code className="mt-2 block truncate rounded-md bg-surface-1 px-3 py-2 font-mono text-[11.5px] text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]">
                    <span className="text-cyan">{s.tool.name}</span>(
                    {Object.entries(s.tool.args)
                      .map(([k, v]) => `${k}=${typeof v === "string" ? `"${v}"` : v}`)
                      .join(", ")}
                    )<span className="ml-2 text-subtle">{s.durationMs}ms</span>
                  </code>
                )}
                {s.hypotheses && (
                  <ul className="mt-2.5 flex flex-col gap-1.5">
                    {s.hypotheses.map((h, j) => (
                      <li key={h.label} className="grid grid-cols-[1fr_40px] items-center gap-3 text-[13px]">
                        <span className={j === 0 ? "text-foreground" : "text-muted-foreground"}>{h.label}</span>
                        <span className="text-right text-muted-foreground tabular">{Math.round(h.p * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
