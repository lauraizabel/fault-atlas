import { STRATEGY_COLOR } from "@/lib/data/benchmarks";

/** Identity mark for a strategy; always shown next to its name, never alone. */
export function Swatch({ strategy }: { strategy: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: STRATEGY_COLOR[strategy] }} />;
}
