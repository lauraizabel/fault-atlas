import { ExperimentsView } from "@/components/experiments/experiments-view";

export const metadata = { title: "Experiments" };

export default function ExperimentsPage() {
  return (
    <div className="mx-auto w-full max-w-[1180px] px-8 py-10">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Experiments</h1>
      <p className="mt-1.5 mb-8 max-w-xl text-[14px] text-muted-foreground">
        The questions this lab is trying to answer, and what we know so far.
      </p>
      <ExperimentsView />
    </div>
  );
}
