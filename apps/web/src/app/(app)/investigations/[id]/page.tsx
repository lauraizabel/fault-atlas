import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, Play } from "lucide-react";
import { RUNS } from "@/lib/data/runs";
import { getIncident } from "@/lib/data/incidents";
import { getStrategy } from "@/lib/data/strategies";
import { RUN_META } from "@/lib/data/report";
import { OutcomeChip } from "@/components/overview/outcome-chip";
import { VerdictPanel } from "@/components/report/verdict-panel";
import { RunTimeline } from "@/components/report/run-timeline";
import { EvidenceList, NextSteps, RunStats } from "@/components/report/side-sections";

export function generateStaticParams() {
  return RUNS.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: PageProps<"/investigations/[id]">) {
  const { id } = await params;
  return { title: id };
}

export default function InvestigationPage({ params }: PageProps<"/investigations/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-[1180px] px-8 py-10"><BackLink /></div>}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = RUNS.find((r) => r.id === id);

  if (!run) {
    return (
      <div className="mx-auto w-full max-w-[1080px] px-8 py-10">
        <BackLink />
        <div className="panel mt-6 p-8">
          <p className="text-[15px] font-medium">Report not available</p>
          <p className="mt-1 max-w-md text-[13.5px] text-muted-foreground">
            <span className="font-mono">{id}</span> isn’t part of the sample replays yet. Reports exist for the three
            “Checkout requests failing” runs.
          </p>
        </div>
      </div>
    );
  }

  const incident = getIncident(run.incidentId);
  const strategy = getStrategy(run.strategyId);
  const meta = RUN_META[run.id];

  return (
    <div className="mx-auto w-full max-w-[1180px] px-8 py-10">
      <BackLink />

      <header className="mt-5 flex items-end justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-semibold tracking-[-0.02em]">{incident.title}</h1>
            {meta && <OutcomeChip outcome={meta.outcome} />}
          </div>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {strategy.name} <span className="text-subtle">on</span> {meta?.when}
            <span className="ml-2 font-mono text-[12px] text-subtle">{run.id}</span>
          </p>
        </div>
        <Link
          href={`/playground?strategy=${run.strategyId}`}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-surface-3 px-4 text-[13.5px] font-medium transition-colors hover:bg-surface-3/70"
        >
          <Play className="size-3.5 fill-current" /> Replay
        </Link>
      </header>

      <p className="mt-6 max-w-3xl border-l-2 border-border-strong pl-4 text-[13.5px] leading-relaxed text-muted-foreground">
        <span className="text-foreground">Alert received:</span> {incident.alert}
      </p>

      <div className="mt-8">
        <VerdictPanel run={run} />
      </div>

      <div className="mt-10 grid grid-cols-12 gap-10">
        <div className="col-span-7">
          <RunTimeline run={run} />
        </div>
        <aside className="col-span-5 flex flex-col gap-10">
          <EvidenceList ids={run.rootCause.evidence} />
          {meta && <NextSteps items={meta.remediation} wrong={meta.outcome === "wrong"} />}
          <RunStats run={run} strategy={strategy} />
        </aside>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/investigations" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
      <ChevronLeft className="size-3.5" /> Investigations
    </Link>
  );
}
