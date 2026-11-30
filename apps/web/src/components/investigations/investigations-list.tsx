"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { RECENT_INVESTIGATIONS, type Outcome } from "@/lib/data/overview";
import { OutcomeChip } from "@/components/overview/outcome-chip";

export const INCIDENT_TITLE: Record<string, string> = {
  paymentUnreachable: "Checkout requests failing",
  adHighCpu: "Ad latency regression",
  recommendationCacheFailure: "Recommendation memory growth",
  "no-fault control": "Healthy control window",
};

const FILTERS: { id: "all" | Outcome; label: string }[] = [
  { id: "all", label: "All" },
  { id: "correct", label: "Correct" },
  { id: "partial", label: "Partial" },
  { id: "wrong", label: "Misattributed" },
  { id: "abstained", label: "Abstained" },
];

export function InvestigationsList() {
  const [filter, setFilter] = useState<"all" | Outcome>("all");
  const rows = RECENT_INVESTIGATIONS.filter((r) => filter === "all" || r.outcome === filter);
  const count = (id: "all" | Outcome) =>
    id === "all" ? RECENT_INVESTIGATIONS.length : RECENT_INVESTIGATIONS.filter((r) => r.outcome === id).length;

  return (
    <section>
      <div role="tablist" aria-label="Filter by outcome" className="mb-4 flex gap-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-md px-3 text-[13px] transition-colors",
              filter === f.id ? "bg-surface-2 text-foreground shadow-[inset_0_0_0_1px_var(--border-strong)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
            <span className="text-[12px] text-subtle tabular">{count(f.id)}</span>
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="grid grid-cols-[1fr_200px_130px_70px_70px_80px] gap-4 border-b px-5 py-2.5 text-[12px] text-subtle">
          <span>Incident</span>
          <span>Investigator</span>
          <span>Outcome</span>
          <span className="text-right">Time</span>
          <span className="text-right">Cost</span>
          <span className="text-right">When</span>
        </div>
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/investigations/${r.id}`}
                className="grid grid-cols-[1fr_200px_130px_70px_70px_80px] items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/60"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-medium">{INCIDENT_TITLE[r.scenario] ?? r.scenario}</span>
                  <span className="block truncate font-mono text-[11.5px] text-subtle">{r.id}</span>
                </span>
                <span className="truncate text-[13px] text-muted-foreground">{r.strategy}</span>
                <span>
                  <OutcomeChip outcome={r.outcome} />
                </span>
                <span className="text-right text-[13px] text-muted-foreground tabular">{r.duration}</span>
                <span className="text-right text-[13px] text-muted-foreground tabular">{r.cost}</span>
                <span className="text-right text-[12.5px] text-subtle">{r.when}</span>
              </Link>
            </li>
          ))}
          {rows.length === 0 && <li className="px-5 py-10 text-center text-[13px] text-muted-foreground">No investigations with this outcome.</li>}
        </ul>
      </div>
    </section>
  );
}
