"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Kbd, SampleBadge } from "@/components/primitives/misc";

const TITLES: Record<string, string> = {
  "": "Overview",
  playground: "Playground",
  investigations: "Investigations",
  benchmarks: "Benchmarks",
  experiments: "Experiments",
  settings: "Settings",
};

export function TopBar() {
  const pathname = usePathname();
  const [section, ...rest] = pathname.split("/").filter(Boolean);
  const title = TITLES[section ?? ""] ?? section;

  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-3 border-b bg-surface-0/85 px-5 backdrop-blur-md">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
        <span className={rest.length ? "text-muted-foreground" : "font-medium"}>{title}</span>
        {rest.map((r) => (
          <span key={r} className="flex items-center gap-1.5">
            <span className="text-subtle/60">/</span>
            <span className="font-mono text-[12.5px] font-medium">{r}</span>
          </span>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <SampleBadge />
        <button className="inline-flex h-7 w-56 items-center gap-2 rounded-md border bg-surface-1 px-2.5 text-[12.5px] text-subtle transition-colors hover:bg-surface-2 hover:text-muted-foreground">
          <Search className="size-3.5" />
          <span className="flex-1 text-left">Search</span>
          <Kbd>⌘K</Kbd>
        </button>
      </div>
    </header>
  );
}
