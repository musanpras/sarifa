"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type PanelLink = { href: string; label: string };

export function PanelNav({ links }: { links: PanelLink[] }) {
  const path = usePathname();
  if (links.length < 2) return null;
  return (
    <nav aria-label="Navigasi panel" className="no-scrollbar -mx-1 flex min-w-0 items-center gap-1 overflow-x-auto">
      {links.map((l) => {
        const active = l.href === path || (l.href !== links[0].href && path.startsWith(l.href));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
              active ? "bg-paper-deep text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
