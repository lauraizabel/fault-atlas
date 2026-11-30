"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumnBig, FlaskConical, LayoutGrid, Play, ScanSearch, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/playground", label: "Playground", icon: Play },
  { href: "/investigations", label: "Investigations", icon: ScanSearch },
  { href: "/benchmarks", label: "Benchmarks", icon: ChartColumnBig },
  { href: "/experiments", label: "Experiments", icon: FlaskConical },
];

function NavItem({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors duration-150",
        "hover:bg-surface-2 hover:text-foreground",
        active && "bg-surface-2 text-foreground",
      )}
    >
      <Icon className={cn("size-4", active ? "text-amber" : "text-subtle group-hover:text-muted-foreground")} />
      {label}
    </Link>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <aside className="sticky top-0 flex h-svh w-[220px] shrink-0 flex-col border-r bg-surface-0 px-3 py-3">
      <Link href="/" className="flex h-10 items-center gap-2.5 px-2">
        <Logo className="size-6" />
        <span className="text-[14px] font-semibold tracking-[-0.01em]">Fault Atlas</span>
      </Link>

      <nav className="mt-6 flex flex-col gap-0.5" aria-label="Primary">
        {NAV.map((item) => (
          <NavItem key={item.href} {...item} active={isActive(item.href)} />
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-0.5">
        <NavItem href="/settings" label="Settings" icon={Settings} active={isActive("/settings")} />
      </div>
    </aside>
  );
}
