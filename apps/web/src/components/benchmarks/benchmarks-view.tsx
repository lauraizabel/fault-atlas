"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BENCH, SCENARIO_LABEL, STRATEGY_COLOR, aggregate } from "@/lib/data/benchmarks";
import { getStrategy } from "@/lib/data/strategies";
import { CostAccuracyChart } from "./cost-accuracy-chart";
import { Swatch } from "./swatch";

type Metric = "accuracy" | "latencyP50" | "costUsd" | "hallucination";
type Row = ReturnType<typeof aggregate>[number];

const METRICS: { id: Metric; label: string; hint: string; higherBetter: boolean; fmt: (v: number) => string }[] = [
  { id: "accuracy", label: "Root-cause accuracy", hint: "Named the injected fault", higherBetter: true, fmt: (v) => `${Math.round(v * 100)}%` },
  { id: "latencyP50", label: "Time to diagnose", hint: "Median, lower is better", higherBetter: false, fmt: (v) => `${v.toFixed(1)}s` },
  { id: "costUsd", label: "Cost per run", hint: "Mean, lower is better", higherBetter: false, fmt: (v) => `$${v.toFixed(3)}` },
  { id: "hallucination", label: "Unsupported claims", hint: "Claims without evidence, lower is better", higherBetter: false, fmt: (v) => `${Math.round(v * 100)}%` },
];

const RANKS: { id: Metric; label: string }[] = [
  { id: "accuracy", label: "Accuracy" },
  { id: "costUsd", label: "Cost" },
  { id: "latencyP50", label: "Speed" },
];

function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-9 items-center rounded-md border bg-surface-1 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "h-full rounded-[5px] px-3 text-[13px] transition-colors",
            value === o.id ? "bg-surface-3 text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function MetricCard({ metric, rows }: { metric: (typeof METRICS)[number]; rows: Row[] }) {
  const values = rows.map((r) => r[metric.id]);
  const max = Math.max(...values) || 1;
  const best = metric.higherBetter ? Math.max(...values) : Math.min(...values);
  return (
    <div className="panel flex flex-col p-5">
      <div className="text-[13.5px] font-medium">{metric.label}</div>
      <div className="text-[12px] text-subtle">{metric.hint}</div>
      <ul className="mt-5 flex flex-col gap-3.5">
        {rows.map((r) => {
          const v = r[metric.id];
          const isBest = v === best;
          return (
            <li key={r.strategy}>
              <Tooltip>
                <TooltipTrigger render={<div className="group cursor-default" />}>
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="flex items-center gap-2 truncate text-muted-foreground">
                      <Swatch strategy={r.strategy} />
                      {getStrategy(r.strategy).name}
                    </span>
                    <span className={cn("tabular", isBest ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {metric.fmt(v)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-r-[4px] transition-[width,opacity] duration-500 group-hover:opacity-80"
                      style={{ width: `${Math.max(2, (v / max) * 100)}%`, background: STRATEGY_COLOR[r.strategy] }}
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  {getStrategy(r.strategy).name}: {metric.fmt(v)} across {r.n} runs
                </TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function BenchmarksView() {
  const [scenario, setScenario] = useState<string>("all");
  const [rank, setRank] = useState<Metric>("accuracy");

  const filtered = useMemo(() => BENCH.filter((b) => scenario === "all" || b.scenario === scenario), [scenario]);
  const rows = useMemo(() => {
    const a = aggregate(filtered);
    const dir = rank === "accuracy" ? -1 : 1;
    return [...a].sort((x, y) => (x[rank] - y[rank]) * dir);
  }, [filtered, rank]);

  const byAcc = [...rows].sort((a, b) => b.accuracy - a.accuracy);
  const top = byAcc[0];
  const cheapest = [...rows].sort((a, b) => a.costUsd - b.costUsd)[0];
  const totalRuns = rows.reduce((a, r) => a + r.n, 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Scenario"
          value={scenario}
          onChange={setScenario}
          options={[{ id: "all", label: "All scenarios" }, ...Object.entries(SCENARIO_LABEL).map(([id, label]) => ({ id, label }))]}
        />
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[12.5px] text-subtle">Rank by</span>
          <Segmented label="Rank by" value={rank} onChange={setRank} options={RANKS} />
        </div>
      </div>

      <p className="max-w-3xl text-[15px] leading-relaxed">
        <span className="font-medium">{getStrategy(top.strategy).name}</span> finds the right cause most often (
        {Math.round(top.accuracy * 100)}%) at ${top.costUsd.toFixed(3)} per run.{" "}
        {cheapest.strategy !== top.strategy && (
          <span className="text-muted-foreground">
            {getStrategy(cheapest.strategy).name} is {Math.round(top.costUsd / cheapest.costUsd)}× cheaper but right only{" "}
            {Math.round(cheapest.accuracy * 100)}% of the time.
          </span>
        )}{" "}
        <span className="text-subtle">Based on {totalRuns} runs.</span>
      </p>

      <div className="grid grid-cols-4 gap-3">
        {METRICS.map((m) => (
          <MetricCard key={m.id} metric={m} rows={rows} />
        ))}
      </div>

      <CostAccuracyChart rows={filtered} aggregate={rows} />

      <section>
        <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">All numbers</h2>
        <table className="panel w-full overflow-hidden text-[13px]">
          <thead>
            <tr className="border-b text-left text-[12px] text-subtle">
              <th className="px-5 py-2.5 font-normal">Investigator</th>
              <th className="px-3 py-2.5 text-right font-normal">Runs</th>
              {METRICS.map((m) => (
                <th key={m.id} className={cn("px-3 py-2.5 text-right font-normal", rank === m.id && "text-foreground")}>
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.strategy}>
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2.5">
                    <Swatch strategy={r.strategy} />
                    {getStrategy(r.strategy).name}
                  </span>
                </td>
                <td className="px-3 py-3 text-right text-muted-foreground tabular">{r.n}</td>
                {METRICS.map((m) => (
                  <td key={m.id} className="px-3 py-3 text-right text-muted-foreground tabular">
                    {m.fmt(r[m.id])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
