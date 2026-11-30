"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Box, Database, Globe, ScanEye, Waypoints } from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusDot } from "@/components/primitives/status-dot";
import type { Service, ServiceMetrics } from "@/lib/data/types";
import { ms, pct, rps } from "@/lib/format";

export type ServiceNodeData = {
  service: Service;
  metrics: ServiceMetrics;
  focused: boolean;
  selected: boolean;
  dimmed: boolean;
};

export type ServiceNodeType = Node<ServiceNodeData, "service">;

const KIND_ICON = { edge: Waypoints, service: Box, datastore: Database, queue: Box, external: Globe };

function ServiceNodeImpl({ data }: NodeProps<ServiceNodeType>) {
  const { service, metrics, focused, selected, dimmed } = data;
  const Icon = KIND_ICON[service.kind];
  const ghost = service.id === "bad-address";
  const idle = metrics.rps === 0 && !ghost && service.kind !== "external";

  return (
    <div
      className={cn(
        "group relative w-[184px] rounded-lg bg-surface-1 px-3 py-2.5 transition-[opacity,box-shadow,transform] duration-300",
        "shadow-[0_0_0_1px_var(--border-strong),0_6px_16px_-8px_oklch(0_0_0/0.7)]",
        "hover:shadow-[0_0_0_1px_oklch(1_0_0/0.22),0_10px_24px_-10px_oklch(0_0_0/0.8)]",
        ghost && "border border-dashed border-crit/50 bg-crit/[0.05] shadow-none",
        selected && "shadow-[0_0_0_1px_oklch(1_0_0/0.4),0_10px_24px_-10px_oklch(0_0_0/0.8)]",
        focused &&
          "shadow-[0_0_0_1px_var(--amber),0_0_0_4px_oklch(0.78_0.135_62/0.14),0_10px_28px_-10px_oklch(0.78_0.135_62/0.35)]",
        dimmed && "opacity-45",
        ghost && "animate-rise",
      )}
    >
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <Handle id="s-bottom" type="source" position={Position.Bottom} />
      <Handle id="t-top" type="target" position={Position.Top} />

      {(metrics.health === "warn" || metrics.health === "crit") && (
        <span
          className={cn(
            "absolute top-2.5 bottom-2.5 left-0 w-[2px] rounded-full",
            metrics.health === "crit" ? "bg-crit" : "bg-warn",
          )}
        />
      )}

      {focused && (
        <span className="absolute -top-2.5 right-2 inline-flex h-5 items-center gap-1 rounded-md bg-amber px-1.5 text-[10.5px] font-medium text-[oklch(0.2_0.03_60)] shadow-sm">
          <ScanEye className="size-3" /> inspecting
        </span>
      )}

      <div className="flex items-center gap-2">
        {ghost ? (
          <Globe className="size-3.5 text-crit" />
        ) : (
          <StatusDot health={metrics.health} pulse={metrics.health === "crit"} />
        )}
        <span className={cn("flex-1 truncate font-mono text-[12px] font-medium", ghost && "text-crit")}>
          {service.name}
        </span>
        {!ghost && <Icon className="size-3 text-subtle" />}
      </div>

      {ghost ? (
        <div className="mt-1.5 text-[11px] text-crit/80">unresolvable · zero addresses</div>
      ) : (
        <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] text-muted-foreground tabular">
          <span className={cn(idle && "text-warn")}>{idle ? "no traffic" : rps(metrics.rps)}</span>
          <span className={cn(metrics.errorRate > 0.2 ? "text-crit" : metrics.errorRate > 0.02 && "text-warn")}>
            {pct(metrics.errorRate)}
          </span>
          <span className={cn(metrics.p95 > 1500 && "text-warn")}>{metrics.p95 ? ms(metrics.p95) : "—"}</span>
        </div>
      )}
    </div>
  );
}

export const ServiceNode = memo(ServiceNodeImpl);
