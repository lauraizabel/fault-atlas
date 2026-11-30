"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INCIDENTS } from "@/lib/data/incidents";
import { STRATEGIES } from "@/lib/data/strategies";
import type { ReplayStatus } from "@/hooks/use-replay";

/**
 * Two choices and one action: which incident, which investigator, go.
 */
export function PlaygroundToolbar({
  incidentId,
  strategyId,
  onIncident,
  onStrategy,
  status,
  onRun,
  onPause,
  onResume,
  hasRun,
}: {
  incidentId: string;
  strategyId: string;
  onIncident: (id: string) => void;
  onStrategy: (id: string) => void;
  status: ReplayStatus;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  hasRun: boolean;
}) {
  const incidentItems = Object.fromEntries(INCIDENTS.map((i) => [i.id, i.title]));
  const strategyItems = Object.fromEntries(STRATEGIES.map((s) => [s.id, s.name]));
  const running = status === "running";

  const action = running
    ? { label: "Pause", icon: Pause, fn: onPause }
    : status === "paused"
      ? { label: "Resume", icon: Play, fn: onResume }
      : status === "complete"
        ? { label: "Replay investigation", icon: RotateCcw, fn: onRun }
        : { label: "Run investigation", icon: Play, fn: onRun };

  return (
    <div className="flex h-16 shrink-0 items-center gap-4 border-b px-5">
      <Select items={incidentItems} value={incidentId} onValueChange={(v) => v && onIncident(v)}>
        <SelectTrigger className="h-9 gap-2 rounded-md border-transparent bg-transparent px-2 text-[16px] font-semibold tracking-[-0.01em] shadow-none hover:bg-surface-2 dark:bg-transparent dark:hover:bg-surface-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start" className="min-w-[320px] p-1">
          {INCIDENTS.map((i) => (
            <SelectItem key={i.id} value={i.id} className="py-2">
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-medium">{i.title}</span>
                <span className="text-[12px] whitespace-normal text-muted-foreground">{i.alert}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="ml-auto flex items-center gap-2">
        <span className="text-[12.5px] text-subtle">Investigator</span>
        <Select items={strategyItems} value={strategyId} onValueChange={(v) => v && onStrategy(v)}>
          <SelectTrigger className="h-9 w-[210px] rounded-md border-border bg-surface-1 text-[13px] shadow-none hover:bg-surface-2 dark:bg-surface-1 dark:hover:bg-surface-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="end" className="min-w-[300px] p-1">
            {STRATEGIES.map((s) => (
              <SelectItem key={s.id} value={s.id} className="py-2">
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-medium">{s.name}</span>
                  <span className="text-[12px] whitespace-normal text-muted-foreground">{s.description}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <button
          onClick={action.fn}
          disabled={!hasRun}
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-md px-4 text-[13.5px] font-medium transition-[filter,background-color] disabled:opacity-40",
            running ? "bg-surface-3 text-foreground hover:bg-surface-3/80" : "bg-amber text-[oklch(0.2_0.03_60)] hover:brightness-110",
          )}
        >
          <action.icon className={cn("size-3.5", action.icon === Play && "fill-current")} />
          {action.label}
        </button>
      </div>
    </div>
  );
}
