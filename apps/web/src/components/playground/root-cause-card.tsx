import Link from "next/link";
import { cn } from "@/lib/utils";
import type { RootCause } from "@/lib/data/types";

/** The answer, stated first. */
export function RootCauseCard({ rootCause, runId }: { rootCause: RootCause; runId: string }) {
  const c = rootCause.confidence;
  const tone = c >= 0.8 ? "bg-ok" : c >= 0.6 ? "bg-warn" : "bg-crit";
  const word = c >= 0.8 ? "High" : c >= 0.6 ? "Moderate" : "Low";

  return (
    <div className="animate-rise rounded-xl bg-surface-2 p-4 shadow-[inset_0_0_0_1px_var(--border-strong)]">
      <div className="text-[12px] text-amber">Root cause</div>
      <p className="mt-1.5 text-[15px] leading-snug font-medium tracking-[-0.005em]">{rootCause.statement}</p>
      {rootCause.notCause !== "—" && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{rootCause.notCause}</p>
      )}

      <div className="mt-4 flex items-center gap-3">
        <div className="flex w-24 gap-0.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-[2px]", i < Math.round(c * 10) ? tone : "bg-surface-3")} />
          ))}
        </div>
        <span className="text-[12.5px] text-muted-foreground">
          {word} confidence <span className="tabular">({Math.round(c * 100)}%)</span>
        </span>
        <Link href={`/investigations/${runId}`} className="ml-auto text-[12.5px] text-cyan transition-opacity hover:opacity-80">
          Full report
        </Link>
      </div>
    </div>
  );
}
