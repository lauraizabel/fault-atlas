"use client";

import { useEffect, useMemo } from "react";
import { Controls, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { HIDDEN_UNTIL_DISCOVERED, SERVICES } from "@/lib/data/topology";
import type { Dependency, ServiceMetrics } from "@/lib/data/types";
import { ServiceNode, type ServiceNodeType } from "./service-node";
import { DependencyEdge, type DependencyEdgeType } from "./dependency-edge";

const nodeTypes = { service: ServiceNode };
const edgeTypes = { dependency: DependencyEdge };

/** Gently pans the canvas toward whatever the agent is examining. */
function FollowFocus({ focus, following }: { focus: Set<string>; following: boolean }) {
  const { fitView } = useReactFlow();
  const key = [...focus].sort().join(",");
  useEffect(() => {
    const t = setTimeout(() => {
      if (following && focus.size) {
        fitView({ nodes: [...focus].map((id) => ({ id })), padding: 1.1, maxZoom: 1, duration: 900 });
      } else if (!following) {
        fitView({ padding: 0.06, duration: 900 });
      }
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, following]);
  return null;
}

export function TopologyGraph({
  metrics,
  dependencies,
  focus,
  discovered,
  selected,
  onSelect,
  following = false,
}: {
  metrics: Record<string, ServiceMetrics>;
  dependencies: Dependency[];
  /** Services the agent is currently looking at */
  focus: Set<string>;
  /** Services revealed by the investigation so far */
  discovered: Set<string>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  following?: boolean;
}) {
  const visible = (id: string) => !HIDDEN_UNTIL_DISCOVERED.has(id) || discovered.has(id);
  const hasFocus = focus.size > 0;

  const nodes: ServiceNodeType[] = useMemo(
    () =>
      SERVICES.filter((s) => visible(s.id)).map((s) => ({
        id: s.id,
        type: "service",
        position: { x: s.x, y: s.y },
        data: {
          service: s,
          metrics: metrics[s.id],
          focused: focus.has(s.id),
          selected: selected === s.id,
          dimmed: hasFocus && !focus.has(s.id) && selected !== s.id,
        },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [metrics, focus, discovered, selected, hasFocus],
  );

  const edges: DependencyEdgeType[] = useMemo(
    () =>
      dependencies
        .filter((d) => visible(d.source) && visible(d.target))
        .map((d) => {
          const focused = focus.has(d.source) && focus.has(d.target);
          let label: string | undefined;
          if (d.id === "co-bad") label = "UNAVAILABLE";
          else if (d.health !== "ok" && d.rps === 0) label = "0 req/s";
          return {
            id: d.id,
            source: d.source,
            target: d.target,
            sourceHandle: d.sourceHandle,
            targetHandle: d.targetHandle,
            type: "dependency",
            data: { health: d.health, rps: d.rps, focused, dimmed: hasFocus && !focused, label },
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dependencies, focus, discovered, hasFocus],
  );

  return (
    <ReactFlowProvider>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.06 }}
        minZoom={0.4}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onNodeClick={(_, n) => onSelect(selected === n.id ? null : n.id)}
        onPaneClick={() => onSelect(null)}
        proOptions={{ hideAttribution: true }}
        className="canvas-grid"
      >
        <Controls showInteractive={false} position="bottom-right" />
        <FollowFocus focus={focus} following={following} />
      </ReactFlow>
    </ReactFlowProvider>
  );
}
