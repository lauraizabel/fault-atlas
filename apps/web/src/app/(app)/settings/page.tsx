import { STRATEGIES } from "@/lib/data/strategies";

export const metadata = { title: "Settings" };

function Group({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[260px_1fr] gap-10 border-t py-8 first:border-t-0 first:pt-0">
      <div>
        <h2 className="text-[14px] font-medium">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <dl className="panel divide-y divide-border">{children}</dl>
    </section>
  );
}

function Row({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-6 px-5 py-3.5">
      <div>
        <dt className="text-[13.5px]">{label}</dt>
        {hint && <dd className="text-[12px] text-subtle">{hint}</dd>}
      </div>
      <dd className="text-right text-[13.5px] text-muted-foreground">{value}</dd>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto w-full max-w-[1080px] px-8 py-10">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Settings</h1>
      <p className="mt-1.5 mb-10 max-w-xl text-[14px] text-muted-foreground">
        Read-only for now. Values come from the lab’s config files and environment variables.
      </p>

      <Group title="Model provider" description="Investigators call the model through a small provider interface.">
        <Row label="Provider" value="Anthropic" />
        <Row label="API key" value="Not shown" hint="Read from ANTHROPIC_API_KEY in your local .env" />
      </Group>

      <Group title="Investigators" description="Hard limits per run. A run stops when any budget is reached.">
        {STRATEGIES.map((s) => (
          <Row
            key={s.id}
            label={s.name}
            hint={s.model}
            value={
              <span className="tabular">
                {s.budget.toolCalls} queries · {s.budget.tokens / 1000}k tokens · {s.budget.seconds}s
              </span>
            }
          />
        ))}
      </Group>

      <Group title="Lab environment" description="The isolated system faults are injected into.">
        <Row label="System" value="OpenTelemetry Demo 3.1.0" hint="Minimal deployment" />
        <Row label="Network" value="Loopback only" hint="127.0.0.1, no public ports" />
        <Row label="Mode" value="Replay" hint="Live runs need protected access, rate limits and a cost budget" />
      </Group>
    </div>
  );
}
