"use client";

import { memo } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import type { Health } from "@/lib/data/types";

export type DependencyEdgeData = {
  health: Health;
  rps: number;
  focused: boolean;
  dimmed: boolean;
  label?: string;
};

export type DependencyEdgeType = Edge<DependencyEdgeData, "dependency">;

const STROKE: Record<Health, string> = {
  ok: "oklch(1 0 0 / 0.16)",
  warn: "oklch(0.83 0.13 92 / 0.6)",
  crit: "oklch(0.68 0.17 24 / 0.9)",
  unknown: "oklch(1 0 0 / 0.1)",
};

function DependencyEdgeImpl(props: EdgeProps<DependencyEdgeType>) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props;
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;

  const stroke = data.focused && data.health === "ok" ? "oklch(0.78 0.135 62 / 0.8)" : STROKE[data.health];
  const flowing = data.rps > 0;

  return (
    <>
      <BaseEdge
        path={path}
        style={{
          stroke,
          strokeWidth: data.focused ? 1.75 : 1.25,
          opacity: data.dimmed ? 0.35 : 1,
          strokeDasharray: data.health === "crit" || !flowing ? "4 4" : undefined,
          transition: "stroke 300ms, opacity 300ms",
        }}
      />
      {flowing && data.health !== "crit" && !data.dimmed && (
        <path d={path} fill="none" stroke={stroke} strokeWidth={1.25} className="edge-flow" style={{ opacity: 0.55 }} />
      )}
      {data.health === "crit" && (
        <path d={path} fill="none" stroke={stroke} strokeWidth={1.5} className="edge-flow" />
      )}
      {data.label && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute rounded-md bg-surface-0 px-1.5 py-0.5 font-mono text-[10px] shadow-[0_0_0_1px_var(--border-strong)]"
            style={{
              transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`,
              color: data.health === "crit" ? "var(--crit)" : "var(--warn)",
              opacity: data.dimmed ? 0.4 : 1,
            }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const DependencyEdge = memo(DependencyEdgeImpl);
