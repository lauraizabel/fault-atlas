import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvestigationRun } from "@/lib/data/types";
import { GROUND_TRUTH } from "@/lib/data/report";

/** Side by side: what the investigator concluded vs. what was actually broken. */
export function VerdictPanel({ run }: { run: InvestigationRun }) {
  const rc = run.rootCause;
  const truth = GROUND_TRUTH[run.incidentId];
  const correct = rc.service === "checkout";
  const c = rc.confidence;
  const word = c >= 0.8 ? "High" : c >= 0.6 ? "Moderate" : "Low";

  return (
    <section className="panel grid grid-cols-2">
      <div className="p-6">
        <div className="text-[12.5px] text-amber">Investigator’s conclusion</div>
        <p className="mt-2 text-[17px] leading-snug font-medium tracking-[-0.01em]">{rc.statement}</p>
        {rc.notCause !== "—" && <p className="mt-2 text-[13.5px] text-muted-foreground">{rc.notCause}</p>}
        <div className="mt-5 flex items-center gap-3">
          <div className="flex w-28 gap-0.5">
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className={cn("h-1.5 flex-1 rounded-[2px]", i < Math.round(c * 10) ? (c >= 0.8 ? "bg-ok" : c >= 0.6 ? "bg-warn" : "bg-crit") : "bg-surface-3")}
              />
            ))}
          </div>
          <span className="text-[13px] text-muted-foreground">
            {word} confidence <span className="tabular">({Math.round(c * 100)}%)</span>
          </span>
        </div>
      </div>

      <div className="border-l bg-surface-0/40 p-6">
        <div className="text-[12.5px] text-muted-foreground">What was actually broken</div>
        <p className="mt-2 text-[15px] leading-snug">{truth}</p>
        <div
          className={cn(
            "mt-5 inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px]",
            correct ? "bg-ok/10 text-ok" : "bg-crit/10 text-crit",
          )}
        >
          {correct ? <Check className="size-3.5" /> : <X className="size-3.5" />}
          {correct ? "Matches the injected fault" : "Blamed the wrong service"}
        </div>
      </div>
    </section>
  );
}
