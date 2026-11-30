import { Check, CircleSlash, Minus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Outcome } from "@/lib/data/overview";

const MAP: Record<Outcome, { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  correct: { label: "Correct", icon: Check, cls: "text-ok" },
  partial: { label: "Partial", icon: Minus, cls: "text-warn" },
  wrong: { label: "Misattributed", icon: X, cls: "text-crit" },
  abstained: { label: "Abstained", icon: CircleSlash, cls: "text-cyan" },
};

export function OutcomeChip({ outcome }: { outcome: Outcome }) {
  const { label, icon: Icon, cls } = MAP[outcome];
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-md bg-surface-2 px-1.5 text-[11.5px] font-medium ring-1 ring-border ring-inset", cls)}>
      <Icon className="size-3" />
      {label}
    </span>
  );
}
