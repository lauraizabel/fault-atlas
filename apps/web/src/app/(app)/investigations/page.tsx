import { InvestigationsList } from "@/components/investigations/investigations-list";

export const metadata = { title: "Investigations" };

export default function InvestigationsPage() {
  return (
    <div className="mx-auto w-full max-w-[1080px] px-8 py-10">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Investigations</h1>
      <p className="mt-1.5 mb-8 max-w-xl text-[14px] text-muted-foreground">
        Every recorded run, scored against what was actually broken.
      </p>
      <InvestigationsList />
    </div>
  );
}
