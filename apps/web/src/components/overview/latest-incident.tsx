import Link from "next/link";
import { Check, Play, X } from "lucide-react";
import { getIncident } from "@/lib/data/incidents";
import { RUNS } from "@/lib/data/runs";
import { STRATEGIES } from "@/lib/data/strategies";
import { cn } from "@/lib/utils";

/** The latest incident, told as a short story: what broke, and what each investigator concluded. */
export function LatestIncident() {
  const inc = getIncident("inc-0142");
  const runs = RUNS.filter((r) => r.incidentId === inc.id);

  return (
    <section className="panel grid grid-cols-[1fr_1fr] overflow-hidden">
      <div className="flex flex-col p-7">
        <span className="text-[12.5px] text-muted-foreground">Latest incident</span>
        <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">{inc.title}</h2>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-muted-foreground">
          Orders stopped completing. The alert only says the checkout page returns errors, so the investigator has to
          find out why.
        </p>
        <div className="mt-auto pt-8">
          <Link
            href="/playground"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-amber px-4 text-[13.5px] font-medium text-[oklch(0.2_0.03_60)] transition-[filter] hover:brightness-110"
          >
            <Play className="size-3.5 fill-current" /> Watch the investigation
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-l bg-surface-0/40 p-7">
        <span className="text-[12.5px] text-muted-foreground">What each investigator concluded</span>
        {runs.map((r) => {
          const s = STRATEGIES.find((x) => x.id === r.strategyId)!;
          const correct = r.rootCause.service === "checkout";
          return (
            <div key={r.id} className="flex gap-3">
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                  correct ? "bg-ok/15 text-ok" : "bg-crit/15 text-crit",
                )}
              >
                {correct ? <Check className="size-3" /> : <X className="size-3" />}
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">{s.name}</div>
                <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{r.rootCause.statement}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
