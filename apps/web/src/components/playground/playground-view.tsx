"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getIncident } from "@/lib/data/incidents";
import { findRun } from "@/lib/data/runs";
import { getStrategy } from "@/lib/data/strategies";
import { useReplay } from "@/hooks/use-replay";
import { useLiveJitter } from "@/hooks/use-live-jitter";
import { PlaygroundToolbar } from "./playground-toolbar";
import { TopologyGraph } from "./topology-graph";
import { TelemetryTabs, tabForEvidence, type EvidenceTab } from "./telemetry-tabs";
import { InvestigationPanel } from "./investigation-panel";
import { StatusDot } from "@/components/primitives/status-dot";

const EMPTY: never[] = [];

export function PlaygroundView() {
  const [incidentId, setIncidentId] = useState("inc-0142");
  const params = useSearchParams();
  const [strategyId, setStrategyId] = useState(() => {
    const s = params.get("strategy");
    return s && findRun("inc-0142", s) ? s : "tool-loop";
  });
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<{ tab: EvidenceTab; key: number } | null>(null);

  const incident = getIncident(incidentId);
  const strategy = getStrategy(strategyId);
  const run = findRun(incidentId, strategyId);
  const steps = run?.steps ?? EMPTY;
  const replay = useReplay(steps);
  const metrics = useLiveJitter(incident.metrics);

  const revealedSteps = steps.slice(0, replay.revealed);
  const inFlight = replay.status === "running" ? steps[replay.revealed] : undefined;

  // What the agent is looking at: a step the user picked, else the in-flight / latest step.
  const focus = useMemo(() => {
    const step =
      steps.find((s) => s.id === selectedStep) ?? inFlight ?? (replay.status === "complete" ? undefined : revealedSteps.at(-1));
    return new Set(step?.focus ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStep, inFlight, replay.revealed, replay.status, steps]);

  const discovered = useMemo(
    () => new Set([...revealedSteps, ...(inFlight ? [inFlight] : [])].flatMap((s) => s.focus ?? [])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [replay.revealed, inFlight, steps],
  );

  const reset = (fn: () => void) => {
    setSelectedStep(null);
    setEvidence(null);
    fn();
  };

  return (
    <div className="flex h-[calc(100svh-3rem)] min-h-[600px] flex-col">
      <PlaygroundToolbar
        incidentId={incidentId}
        strategyId={strategyId}
        onIncident={(id) => reset(() => setIncidentId(id))}
        onStrategy={(id) => reset(() => setStrategyId(id))}
        status={replay.status}
        onRun={() => reset(replay.run)}
        onPause={replay.pause}
        onResume={replay.resume}
        hasRun={!!run}
      />

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <TopologyGraph
            metrics={metrics}
            dependencies={incident.dependencies}
            focus={focus}
            discovered={discovered}
            selected={selectedService}
            onSelect={setSelectedService}
            following={replay.status === "running"}
          />

          <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-4 text-[12px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><StatusDot health="ok" /> Healthy</span>
            <span className="flex items-center gap-1.5"><StatusDot health="warn" /> Degraded</span>
            <span className="flex items-center gap-1.5"><StatusDot health="crit" /> Failing</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] ring-1 ring-amber" /> Being investigated</span>
          </div>

          {evidence && (
            <div className="absolute inset-x-0 bottom-0 h-[46%] animate-rise border-t bg-surface-1 shadow-[0_-16px_40px_-20px_oklch(0_0_0/0.8)]">
              <TelemetryTabs
                key={evidence.key}
                initial={evidence.tab}
                service={selectedService}
                onClose={() => setEvidence(null)}
              />
            </div>
          )}
        </div>

        <InvestigationPanel
          run={run}
          strategy={strategy}
          revealed={replay.revealed}
          status={replay.status}
          selectedStep={selectedStep}
          onSelectStep={setSelectedStep}
          onEvidence={(id) => setEvidence({ tab: tabForEvidence(id), key: Date.now() })}
        />
      </div>
    </div>
  );
}
