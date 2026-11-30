import Link from "next/link";
import { RECENT_INVESTIGATIONS } from "@/lib/data/overview";
import { OutcomeChip } from "./outcome-chip";

const TITLE: Record<string, string> = {
  paymentUnreachable: "Checkout requests failing",
  adHighCpu: "Ad latency regression",
  recommendationCacheFailure: "Recommendation memory growth",
  "no-fault control": "Healthy control window",
};

export function RecentInvestigations() {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Recent investigations</h2>
        <Link href="/investigations" className="text-[12.5px] text-muted-foreground transition-colors hover:text-foreground">
          View all
        </Link>
      </div>
      <ul className="panel divide-y divide-border">
        {RECENT_INVESTIGATIONS.slice(0, 5).map((r) => (
          <li key={r.id}>
            <Link
              href={`/investigations/${r.id}`}
              className="grid grid-cols-[1fr_200px_130px_70px] items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/60"
            >
              <span className="truncate text-[13.5px] font-medium">{TITLE[r.scenario] ?? r.scenario}</span>
              <span className="truncate text-[13px] text-muted-foreground">{r.strategy}</span>
              <span>
                <OutcomeChip outcome={r.outcome} />
              </span>
              <span className="text-right text-[12.5px] text-subtle">{r.when}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
