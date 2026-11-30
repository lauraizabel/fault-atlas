"use client";

import { BookOpenText, ChartLine, FileText, Rocket, Waypoints, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sparkline } from "@/components/primitives/sparkline";
import { DEPLOYMENTS, FAILING_TRACE, LOGS, METRIC_SERIES, RUNBOOKS } from "@/lib/data/telemetry";
import { Meter } from "@/components/primitives/misc";

const SEV = { INFO: "text-subtle", WARN: "text-warn", ERROR: "text-crit" };

function Evidence({ id }: { id?: string }) {
  if (!id) return null;
  return <span className="rounded bg-amber/10 px-1 py-px font-mono text-[10px] text-amber">{id}</span>;
}

function LogsView({ service }: { service: string | null }) {
  const rows = service ? LOGS.filter((l) => l.service === service) : LOGS;
  return (
    <div className="font-mono text-[11.5px]">
      {rows.length === 0 && <p className="px-4 py-6 text-muted-foreground">No log lines for {service} in window.</p>}
      {rows.map((l) => (
        <div key={l.id} className="grid grid-cols-[92px_46px_120px_1fr_auto] items-baseline gap-3 border-b border-border/50 px-4 py-1.5 transition-colors hover:bg-surface-2/60">
          <span className="text-subtle tabular">{l.ts}</span>
          <span className={SEV[l.severity]}>{l.severity}</span>
          <span className="truncate text-muted-foreground">{l.service}</span>
          <span className="truncate text-foreground/90">{l.body}</span>
          <span className="flex items-center gap-2">
            <Evidence id={l.evidenceId} />
            {l.traceId && <span className="text-cyan/80">{l.traceId}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

function MetricsView() {
  return (
    <div className="grid grid-cols-2 gap-px bg-border">
      {METRIC_SERIES.map((s) => {
        const last = s.data.at(-1)! * s.scale;
        const color = s.health === "crit" ? "var(--crit)" : s.health === "warn" ? "var(--warn)" : "var(--cyan)";
        return (
          <div key={s.id} className="flex items-center gap-4 bg-surface-1 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-mono text-[11.5px] text-muted-foreground">{s.label}</span>
                <Evidence id={s.evidenceId} />
              </div>
              <div className="mt-1 font-mono text-[17px] tabular">
                {last >= 100 ? Math.round(last) : last.toFixed(s.unit === "%" ? 1 : 2)}
                <span className="ml-0.5 text-[11px] text-subtle">{s.unit}</span>
              </div>
            </div>
            <Sparkline data={s.data} stroke={color} width={200} height={40} highlightFrom={8} />
          </div>
        );
      })}
    </div>
  );
}

function TracesView() {
  const t = FAILING_TRACE;
  return (
    <div className="px-4 py-3">
      <div className="mb-2.5 flex items-center gap-2 text-[12px]">
        <span className="font-mono text-cyan">{t.traceId}</span>
        <span className="text-muted-foreground">{t.root}</span>
        <span className="font-mono text-subtle">{t.durationMs}ms</span>
        <Evidence id={t.evidenceId} />
      </div>
      <div className="flex flex-col gap-1">
        {t.spans.map((s) => (
          <div key={s.id} className="grid grid-cols-[260px_1fr] items-center gap-3 text-[11.5px]">
            <div className="flex items-center gap-1.5 truncate" style={{ paddingLeft: s.depth * 12 }}>
              <span className={cn("size-1.5 shrink-0 rounded-full", s.status === "error" ? "bg-crit" : "bg-ok")} />
              <span className="font-mono text-muted-foreground">{s.service}</span>
              <span className="truncate text-foreground/90">{s.name}</span>
            </div>
            <div className="relative h-4 rounded-sm bg-surface-2/60">
              <div
                className={cn("absolute top-1 bottom-1 rounded-sm", s.status === "error" ? "bg-crit/70" : "bg-cyan/50")}
                style={{ left: `${(s.start / t.durationMs) * 100}%`, width: `max(2px, ${(s.duration / t.durationMs) * 100}%)` }}
              />
              {s.note && (
                <span className="absolute top-1/2 right-1.5 -translate-y-1/2 font-mono text-[10px] text-crit">{s.note}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DeploymentsView() {
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-border/50 bg-ok/[0.04] px-4 py-2 text-[12px] text-muted-foreground">
        <span className="size-1.5 rounded-full bg-ok" /> No deployments in the incident window or the 24h before it.
      </div>
      {DEPLOYMENTS.map((d) => (
        <div key={d.id} className="grid grid-cols-[160px_80px_1fr_auto] items-center gap-3 border-b border-border/50 px-4 py-2 text-[12px]">
          <span className="font-mono">{d.service}</span>
          <span className="font-mono text-muted-foreground">{d.version}</span>
          <span className="text-subtle">via {d.by}</span>
          <span className="font-mono text-[11.5px] text-muted-foreground tabular">{d.at}</span>
        </div>
      ))}
    </div>
  );
}

function RunbooksView() {
  return (
    <div>
      {RUNBOOKS.map((r) => (
        <div key={r.id} className="flex items-center gap-4 border-b border-border/50 px-4 py-2.5 transition-colors hover:bg-surface-2/60">
          <BookOpenText className="size-3.5 text-subtle" />
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px]">{r.title}</div>
            <div className="font-mono text-[11px] text-subtle">
              {r.id} · {r.service} · {r.steps} steps · updated {r.updated}
            </div>
          </div>
          <div className="flex w-32 items-center gap-2">
            <Meter value={r.score} tone="cyan" />
            <span className="font-mono text-[11px] text-muted-foreground tabular">{r.score.toFixed(2)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

const TABS = [
  { id: "logs", label: "Logs", icon: FileText },
  { id: "metrics", label: "Metrics", icon: ChartLine },
  { id: "traces", label: "Traces", icon: Waypoints },
  { id: "deploys", label: "Deployments", icon: Rocket },
  { id: "runbooks", label: "Runbooks", icon: BookOpenText },
];

export type EvidenceTab = "logs" | "metrics" | "traces" | "deploys" | "runbooks";

export function tabForEvidence(id: string): EvidenceTab {
  if (id.startsWith("ev-l")) return "logs";
  if (id.startsWith("ev-t")) return "traces";
  if (id.startsWith("ev-m")) return "metrics";
  if (id.startsWith("ev-d")) return "deploys";
  return "runbooks";
}

/** Evidence drawer: the raw telemetry behind a step, opened on demand. */
export function TelemetryTabs({
  service,
  initial,
  onClose,
}: {
  service: string | null;
  initial: EvidenceTab;
  onClose: () => void;
}) {
  return (
    <Tabs defaultValue={initial} className="flex h-full min-h-0 flex-col gap-0">
      <div className="flex items-center gap-3 border-b px-3">
        <span className="pl-1.5 text-[13px] font-medium">Evidence</span>
        <TabsList variant="line" className="h-10 gap-0">
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="h-10 px-2.5 text-[12.5px] font-normal data-active:font-medium">
              <Icon className="size-3.5" /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <button
          onClick={onClose}
          aria-label="Close evidence"
          className="ml-auto inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TabsContent value="logs"><LogsView service={service} /></TabsContent>
        <TabsContent value="metrics"><MetricsView /></TabsContent>
        <TabsContent value="traces"><TracesView /></TabsContent>
        <TabsContent value="deploys"><DeploymentsView /></TabsContent>
        <TabsContent value="runbooks"><RunbooksView /></TabsContent>
      </div>
    </Tabs>
  );
}
