import { BenchmarksView } from "@/components/benchmarks/benchmarks-view";

export const metadata = { title: "Benchmarks" };

export default function BenchmarksPage() {
  return (
    <div className="mx-auto w-full max-w-[1180px] px-8 py-10">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Benchmarks</h1>
      <p className="mt-1.5 mb-8 max-w-xl text-[14px] text-muted-foreground">
        Which investigator should you trust, and what does it cost?
      </p>
      <BenchmarksView />
    </div>
  );
}
