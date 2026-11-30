"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { EXPERIMENTS, type ExperimentStatus } from "@/lib/data/experiments";

const STATUS: Record<ExperimentStatus, { label: string; cls: string; dot: string }> = {
  "in-progress": { label: "In progress", cls: "text-cyan", dot: "bg-cyan" },
  planned: { label: "Planned", cls: "text-muted-foreground", dot: "bg-subtle" },
  concluded: { label: "Concluded", cls: "text-ok", dot: "bg-ok" },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-6 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-[13px] font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Bullets({ items, numbered }: { items: string[]; numbered?: boolean }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((t, i) => (
        <li key={t} className="flex gap-3 text-[14px] leading-relaxed">
          {numbered ? (
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] text-muted-foreground tabular">
              {i + 1}
            </span>
          ) : (
            <span className="mt-[9px] size-1 shrink-0 rounded-full bg-subtle" />
          )}
          <span>{t}</span>
        </li>
      ))}
    </ol>
  );
}

export function ExperimentsView() {
  const [selected, setSelected] = useState(EXPERIMENTS[0].id);
  const exp = EXPERIMENTS.find((e) => e.id === selected)!;
  const st = STATUS[exp.status];

  return (
    <div className="grid grid-cols-[340px_1fr] gap-6">
      <ul className="flex flex-col gap-2" aria-label="Experiments">
        {EXPERIMENTS.map((e) => {
          const s = STATUS[e.status];
          const active = e.id === selected;
          return (
            <li key={e.id}>
              <button
                onClick={() => setSelected(e.id)}
                aria-current={active}
                className={cn(
                  "w-full rounded-xl p-4 text-left transition-all duration-150",
                  active ? "panel shadow-[0_0_0_1px_var(--border-strong)]" : "hover:bg-surface-1",
                )}
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-mono text-subtle">{e.id}</span>
                  <span className={cn("flex items-center gap-1.5", s.cls)}>
                    <span className={cn("size-1.5 rounded-full", s.dot)} />
                    {s.label}
                  </span>
                </div>
                <div className="mt-1.5 text-[14px] font-medium">{e.title}</div>
                <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{e.question}</p>
              </button>
            </li>
          );
        })}
      </ul>

      <article key={exp.id} className="panel animate-rise p-8">
        <div className="flex items-center gap-3 text-[12.5px]">
          <span className="font-mono text-subtle">{exp.id}</span>
          <span className={cn("flex items-center gap-1.5", st.cls)}>
            <span className={cn("size-1.5 rounded-full", st.dot)} />
            {st.label}
          </span>
          <span className="ml-auto text-subtle">Updated {exp.updated}</span>
        </div>
        <h2 className="mt-3 text-[22px] font-semibold tracking-[-0.02em]">{exp.title}</h2>
        <p className="mt-1.5 text-[15px] text-muted-foreground">{exp.question}</p>

        <div className="mt-8">
          <Section title="Hypothesis">
            <p className="max-w-2xl text-[15px] leading-relaxed">{exp.hypothesis}</p>
          </Section>
          <Section title="Setup">
            <Bullets items={exp.setup} />
          </Section>
          <Section title="Findings">
            {exp.findings.length ? (
              <Bullets items={exp.findings} />
            ) : (
              <p className="text-[14px] text-muted-foreground">No findings yet. Runs haven’t started.</p>
            )}
          </Section>
          <Section title="Next steps">
            <Bullets items={exp.nextSteps} numbered />
          </Section>
        </div>
      </article>
    </div>
  );
}
