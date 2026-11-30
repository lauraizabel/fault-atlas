"use client";

import { useState } from "react";
import { STRATEGY_COLOR, SCENARIO_LABEL, type BenchRow, type aggregate } from "@/lib/data/benchmarks";
import { getStrategy } from "@/lib/data/strategies";
import { Swatch } from "./swatch";

type Agg = ReturnType<typeof aggregate>[number];

const W = 720;
const H = 300;
const M = { t: 16, r: 24, b: 40, l: 48 };
const X_MAX = 0.25;

const x = (v: number) => M.l + (v / X_MAX) * (W - M.l - M.r);
const y = (v: number) => M.t + (1 - v) * (H - M.t - M.b);

type Hover = { cx: number; cy: number; title: string; lines: string[] } | null;

/** Scatter: is the extra cost worth the accuracy? One dot per investigator per scenario; ringed dot = average. */
export function CostAccuracyChart({ rows, aggregate: agg }: { rows: BenchRow[]; aggregate: Agg[] }) {
  const [hover, setHover] = useState<Hover>(null);

  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-6">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Is the extra cost worth it?</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Cost per run against accuracy. Up and to the left is better. Small dots are single scenarios, ringed dots are the average.
          </p>
        </div>
        <ul className="flex shrink-0 gap-4 text-[12.5px] text-muted-foreground" aria-label="Legend">
          {agg.map((a) => (
            <li key={a.strategy} className="flex items-center gap-2">
              <Swatch strategy={a.strategy} /> {getStrategy(a.strategy).name}
            </li>
          ))}
        </ul>
      </div>

      <div className="panel relative p-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Scatter plot of cost per run versus accuracy">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke="oklch(1 0 0 / 0.06)" />
              <text x={M.l - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-subtle text-[11px]">
                {t * 100}%
              </text>
            </g>
          ))}
          {[0, 0.05, 0.1, 0.15, 0.2, 0.25].map((t) => (
            <text key={t} x={x(t)} y={H - M.b + 18} textAnchor="middle" className="fill-subtle text-[11px]">
              ${t.toFixed(2)}
            </text>
          ))}
          <text x={(W + M.l) / 2} y={H - 4} textAnchor="middle" className="fill-subtle text-[11px]">
            Mean cost per run
          </text>

          {rows.map((r) => (
            <circle
              key={`${r.scenario}-${r.strategy}`}
              cx={x(r.costUsd)}
              cy={y(r.accuracy)}
              r={4.5}
              fill={STRATEGY_COLOR[r.strategy]}
              fillOpacity={0.55}
              stroke="var(--surface-1)"
              strokeWidth={2}
            />
          ))}

          {agg.map((a) => (
            <g key={a.strategy}>
              <circle cx={x(a.costUsd)} cy={y(a.accuracy)} r={7} fill={STRATEGY_COLOR[a.strategy]} stroke="var(--surface-1)" strokeWidth={2} />
              <circle cx={x(a.costUsd)} cy={y(a.accuracy)} r={10} fill="none" stroke={STRATEGY_COLOR[a.strategy]} strokeOpacity={0.5} />
              <text x={x(a.costUsd) + 15} y={y(a.accuracy)} dominantBaseline="middle" className="fill-foreground text-[12px]" stroke="var(--surface-1)" strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">
                {getStrategy(a.strategy).name}
              </text>
            </g>
          ))}

          {/* Hit targets, larger than the marks */}
          {rows.map((r) => (
            <circle
              key={`hit-${r.scenario}-${r.strategy}`}
              cx={x(r.costUsd)}
              cy={y(r.accuracy)}
              r={11}
              fill="transparent"
              onMouseEnter={() =>
                setHover({
                  cx: x(r.costUsd),
                  cy: y(r.accuracy),
                  title: getStrategy(r.strategy).name,
                  lines: [SCENARIO_LABEL[r.scenario], `${Math.round(r.accuracy * 100)}% accurate · $${r.costUsd.toFixed(3)} · ${r.n} runs`],
                })
              }
              onMouseLeave={() => setHover(null)}
            />
          ))}
          {agg.map((a) => (
            <circle
              key={`hit-${a.strategy}`}
              cx={x(a.costUsd)}
              cy={y(a.accuracy)}
              r={14}
              fill="transparent"
              onMouseEnter={() =>
                setHover({
                  cx: x(a.costUsd),
                  cy: y(a.accuracy),
                  title: `${getStrategy(a.strategy).name} (average)`,
                  lines: [`${Math.round(a.accuracy * 100)}% accurate · $${a.costUsd.toFixed(3)} · ${a.n} runs`],
                })
              }
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>

        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md bg-popover px-3 py-2 text-[12px] shadow-float"
            style={{ left: `calc(${(hover.cx / W) * 100}% + 0px)`, top: `calc(${(hover.cy / H) * 100}% + 4px)` }}
          >
            <div className="font-medium">{hover.title}</div>
            {hover.lines.map((l) => (
              <div key={l} className="text-muted-foreground">
                {l}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
