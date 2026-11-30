import { cn } from "@/lib/utils";
import type { Health } from "@/lib/data/types";

export const HEALTH_LABEL: Record<Health, string> = {
  ok: "Healthy",
  warn: "Degraded",
  crit: "Critical",
  unknown: "Unknown",
};

const DOT: Record<Health, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  crit: "bg-crit",
  unknown: "bg-subtle",
};

export const HEALTH_TEXT: Record<Health, string> = {
  ok: "text-ok",
  warn: "text-warn",
  crit: "text-crit",
  unknown: "text-subtle",
};

export function StatusDot({
  health,
  pulse,
  className,
}: {
  health: Health;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex size-2 shrink-0", className)} aria-label={HEALTH_LABEL[health]}>
      {pulse && (
        <span className={cn("absolute inset-0 rounded-full opacity-60 animate-ping", DOT[health])} style={{ animationDuration: "2s" }} />
      )}
      <span className={cn("relative inline-flex size-2 rounded-full", DOT[health])} />
    </span>
  );
}

export function HealthBadge({ health, className }: { health: Health; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-md bg-surface-2 px-1.5 text-[11px] font-medium ring-1 ring-border ring-inset",
        HEALTH_TEXT[health],
        className,
      )}
    >
      <StatusDot health={health} className="size-1.5 [&>span]:size-1.5" />
      {HEALTH_LABEL[health]}
    </span>
  );
}
