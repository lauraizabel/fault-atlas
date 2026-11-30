import { BookOpenText, ChartLine, FileText, Rocket, TriangleAlert, Waypoints } from "lucide-react";
import { EVIDENCE } from "@/lib/data/report";
import type { InvestigationRun, Strategy } from "@/lib/data/types";
import { ms, tokens, usd } from "@/lib/format";

const KIND_ICON = { metric: ChartLine, trace: Waypoints, log: FileText, deploy: Rocket, runbook: BookOpenText };

function Heading({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>
      {sub && <p className="mt-1 text-[13px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function EvidenceList({ ids }: { ids: string[] }) {
  return (
    <section>
      <Heading sub="What the conclusion rests on.">Evidence used</Heading>
      <ul className="flex flex-col gap-3">
        {ids.map((id) => {
          const e = EVIDENCE[id];
          if (!e) return null;
          const Icon = KIND_ICON[e.kind];
          return (
            <li key={id} className="flex gap-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-2">
                <Icon className="size-3.5 text-cyan" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium">{e.title}</div>
                <div className="text-[12.5px] text-muted-foreground">{e.detail}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NextSteps({ items, wrong }: { items: string[]; wrong: boolean }) {
  return (
    <section>
      <Heading sub="Suggestions only. Fault Atlas never changes the system.">Suggested next steps</Heading>
      {wrong && (
        <div className="mb-3 flex gap-2 rounded-md bg-crit/10 px-3 py-2 text-[12.5px] text-crit">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          These follow from a wrong diagnosis and would not have fixed the incident.
        </div>
      )}
      <ol className="flex flex-col gap-2.5">
        {items.map((t, i) => (
          <li key={t} className="flex gap-3 text-[13.5px] leading-relaxed">
            <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] text-muted-foreground tabular">
              {i + 1}
            </span>
            <span className={wrong ? "text-muted-foreground line-through decoration-subtle/60" : undefined}>{t}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function RunStats({ run, strategy }: { run: InvestigationRun; strategy: Strategy }) {
  const t = run.totals;
  const items = [
    { label: "Time to diagnose", value: ms(t.durationMs), sub: `budget ${strategy.budget.seconds}s` },
    { label: "Telemetry queries", value: String(t.toolCalls), sub: `budget ${strategy.budget.toolCalls}` },
    { label: "Tokens", value: tokens(t.inputTokens + t.outputTokens), sub: `${tokens(t.inputTokens)} in · ${tokens(t.outputTokens)} out` },
    { label: "Cost", value: usd(t.costUsd), sub: strategy.model },
  ];
  return (
    <section>
      <Heading>Cost and speed</Heading>
      <dl className="panel grid grid-cols-2">
        {items.map((it, i) => (
          <div key={it.label} className={`p-4 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t" : ""}`}>
            <dt className="text-[12px] text-muted-foreground">{it.label}</dt>
            <dd className="mt-1 text-[20px] font-semibold tracking-[-0.02em] tabular">{it.value}</dd>
            <dd className="truncate text-[11.5px] text-subtle">{it.sub}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
