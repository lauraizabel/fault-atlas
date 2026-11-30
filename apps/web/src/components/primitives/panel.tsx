import { cn } from "@/lib/utils";

export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("panel flex flex-col overflow-hidden", className)} {...props} />;
}

export function PanelHeader({
  title,
  description,
  icon: Icon,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex min-h-11 items-center gap-3 border-b px-4 py-2.5", className)}>
      {Icon && <Icon className="size-3.5 text-subtle" />}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[13px] font-medium tracking-[-0.005em]">{title}</h2>
        {description && <p className="truncate text-xs text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </header>
  );
}

export function Label({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("text-[11px] font-medium tracking-[0.04em] text-subtle uppercase", className)}
      {...props}
    />
  );
}
