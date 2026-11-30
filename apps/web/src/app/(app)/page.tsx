import { LatestIncident } from "@/components/overview/latest-incident";
import { RecentInvestigations } from "@/components/overview/recent-investigations";

export default function OverviewPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-10 px-8 py-10">
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Overview</h1>
        <p className="mt-1.5 max-w-xl text-[14px] text-muted-foreground">
          Break a realistic system on purpose, let an AI investigator find the cause, and see whether it got it right.
        </p>
      </div>
      <LatestIncident />
      <RecentInvestigations />
    </div>
  );
}
