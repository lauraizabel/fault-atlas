import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-border-strong bg-surface-2 px-1 font-mono text-[10px] text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function MonoId({ className, ...props }: React.ComponentProps<"span">) {
  return <span className={cn("font-mono text-[12px] text-muted-foreground", className)} {...props} />;
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "inline-flex h-6 shrink-0 cursor-default items-center whitespace-nowrap gap-1.5 rounded-md border border-dashed border-border-strong px-2 text-[11px] text-muted-foreground",
              className,
            )}
          />
        }
      >
        <FlaskConical className="size-3" />
        Sample data
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        Values are illustrative replay fixtures. No benchmark results have been measured yet.
      </TooltipContent>
    </Tooltip>
  );
}

/** Horizontal meter, 0..1 */
export function Meter({
  value,
  className,
  tone = "amber",
}: {
  value: number;
  className?: string;
  tone?: "amber" | "cyan" | "ok" | "warn" | "crit" | "muted";
}) {
  const bg = {
    amber: "bg-amber",
    cyan: "bg-cyan",
    ok: "bg-ok",
    warn: "bg-warn",
    crit: "bg-crit",
    muted: "bg-muted-foreground",
  }[tone];
  return (
    <div className={cn("h-1 w-full overflow-hidden rounded-full bg-surface-3", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out", bg)} style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  meta,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-6">
      <div className="min-w-0">
        {meta && <div className="mb-2 flex items-center gap-2">{meta}</div>}
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13.5px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
