import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL } from "@/modules/auth/permissions";
import type { SessionUser } from "@/modules/auth/session";
import { staffLogout } from "@/modules/auth/staff.actions";
import { PanelNav, type PanelLink } from "./panel-nav";

/** Shared top bar for the outlet, courier and admin panels. Dense and plain: these are work tools. */
export function PanelShell({ user, area, links, children, wide = false }: { user: SessionUser; area: string; links: PanelLink[]; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className={`mx-auto flex h-14 items-center gap-3 px-4 ${wide ? "max-w-[1600px]" : "max-w-5xl"}`}>
          <Link href={links[0]?.href ?? "/"} className="flex min-h-11 items-baseline gap-2">
            <span className="font-display text-xl font-semibold text-primary">Sarifa</span>
            <span className="text-sm font-semibold text-muted-foreground">{area}</span>
          </Link>
          <PanelNav links={links} />
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</p>
            </div>
            <form action={staffLogout}>
              <Button type="submit" variant="ghost" size="icon" aria-label="Keluar">
                <LogOut />
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className={`mx-auto px-4 pb-16 pt-4 ${wide ? "max-w-[1600px]" : "max-w-5xl"}`}>{children}</div>
    </div>
  );
}
