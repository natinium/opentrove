"use client";

/**
 * `opentrove-ops` standalone shell: a persistent Deep Nebula sidebar (the
 * 11 modules in four grouped sections, live queue/report badges, trust
 * engine status tile) plus a dedicated sticky admin top navbar (breadcrumb,
 * quick jump search, theme toggle, CSV export, ops notification bell).
 * Desktop renders the rail inline (`lg:sticky`); mobile collapses it into
 * a `<Sheet>` drawer. No consumer storefront chrome is reused here.
 */
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronRight,
  Download,
  Gauge,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  Webhook,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminHealth, useAdminOverview } from "@/hooks/api/admin";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export interface AdminShellUser {
  id: string;
  name: string | null;
  email: string;
  handle: string | null;
  role: string;
  banned: boolean;
}

/** One sidebar navigation link. */
interface NavItem {
  label: string;
  href: string;
  icon: typeof Gauge;
  /** Reads the live urgent badge from the shared overview payload. */
  badge?: (overview: {
    queueCount: number;
    openReports: number;
    flagged: number;
    pending: number;
  }) => number | undefined;
}

/** The four grouped sections — all 11 admin modules. */
const NAV_SECTIONS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Platform",
    items: [
      { label: "Bento Overview", href: "/admin", icon: LayoutDashboard },
      { label: "Live Analytics", href: "/admin/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Catalog & Trust",
    items: [
      {
        label: "Moderation Queue",
        href: "/admin/moderation",
        icon: ListChecks,
        badge: (o) => o.queueCount,
      },
      { label: "All Inventory", href: "/admin/listings", icon: Boxes },
      {
        label: "Abuse Reports",
        href: "/admin/reports",
        icon: ShieldCheck,
        badge: (o) => o.openReports,
      },
      { label: "Categories & Schemas", href: "/admin/categories", icon: Tags },
    ],
  },
  {
    label: "Community & Billing",
    items: [
      { label: "Users & KYC", href: "/admin/users", icon: Users },
      { label: "Billing Ledger", href: "/admin/transactions", icon: Building2 },
    ],
  },
  {
    label: "Developer & System",
    items: [
      { label: "API & Webhooks", href: "/admin/webhooks", icon: Webhook },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: ArrowLeftRight },
      { label: "Platform Rules", href: "/admin/settings", icon: Settings },
    ],
  },
];

/** Breadcrumb title for the active module (matches sidebar labels). */
function activeTitle(pathname: string): string {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (pathname === item.href) return item.label;
    }
  }
  return "Control Plane";
}

export function AdminShell({
  user,
  role,
  children,
}: Readonly<{ user: AdminShellUser; role: string; children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [jump, setJump] = useState("");
  const { data: overview, isPending: overviewPending } = useAdminOverview();
  const { data: health } = useAdminHealth();

  const flagged = overview?.statusBreakdown.find((row) => row.status === "flagged")?.count ?? 0;
  const pending = overview?.statusBreakdown.find((row) => row.status === "pending")?.count ?? 0;
  const badgeState = {
    queueCount: overview?.queueCount ?? 0,
    openReports: overview?.openReports ?? 0,
    flagged,
    pending,
  };

  const signOut = async () => {
    await authClient.signOut();
    router.push("/explore");
  };

  const submitJump = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = jump.trim();
    if (!q) return;
    router.push(`/admin/moderation?q=${encodeURIComponent(q)}`);
    setJump("");
  };

  const exportCsv = () => {
    const url = "/api/v1/admin/listings?format=csv";
    void fetch(url, { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Export failed (${response.status})`);
        const blob = await response.blob();
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = "opentrove-listings.csv";
        anchor.click();
        URL.revokeObjectURL(href);
        toast.success("Inventory CSV exported");
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Export failed"),
      );
  };

  const sidebar = (
    <div className="flex h-full flex-col gap-1 overflow-y-auto bg-[#080523] p-4 text-indigo-100/90">
      <Link
        href="/admin"
        className="mb-4 flex items-center gap-2.5 px-1 py-2"
        onClick={() => setMobileOpen(false)}
      >
        <OpenTroveLogo className="size-7" tag="Ops" />
        <div className="leading-tight">
          <p className="font-display text-sm font-bold text-white">opentrove-ops</p>
          <p className="text-[11px] text-indigo-300/70">Admin Control Plane</p>
        </div>
      </Link>

      {NAV_SECTIONS.map((section) => (
        <nav key={section.label} aria-label={section.label} className="mb-2">
          <p className="px-2 pb-1 text-[10px] font-semibold tracking-widest text-indigo-300/50 uppercase">
            {section.label}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = pathname === item.href;
              const badge = item.badge?.(badgeState);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-white/10 text-white"
                        : "text-indigo-100/70 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <item.icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && overviewPending ? (
                      <Skeleton className="size-4 rounded-full" />
                    ) : item.badge && badge !== undefined && badge > 0 ? (
                      <span className="flex min-w-5 justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ))}

      <Separator className="my-3 bg-white/10" />

      {/* Trust engine + DB health status tile */}
      <div className="rounded-xl bg-white/5 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <Gauge aria-hidden="true" className="size-3.5 text-emerald-400" />
            Trust Engine
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-bold",
              (health?.status ?? "ok") === "ok"
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-amber-500/15 text-amber-300",
            )}
          >
            {(health?.status ?? "checking") === "ok" ? "Active" : (health?.status ?? "…")}
          </span>
        </div>
        <p className="mt-1.5 text-indigo-300/70">
          Neon Postgres{" "}
          {health?.dbLatencyMs !== null && health?.dbLatencyMs !== undefined
            ? `· ${health.dbLatencyMs} ms`
            : ""}
        </p>
        <p className="mt-2 truncate font-medium text-white">
          {user.name ?? user.email}
          <span className="ml-1 font-normal text-indigo-300/70">({role})</span>
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 h-8 w-full justify-start gap-2 px-2 text-indigo-100/80 hover:bg-white/10 hover:text-white"
          onClick={() => void signOut()}
        >
          <LogOut aria-hidden="true" className="size-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Desktop sidebar rail */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">{sidebar}</aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Dedicated admin top navbar */}
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 border-0 bg-[#080523] p-0">
              <SheetTitle className="sr-only">Admin navigation</SheetTitle>
              {sidebar}
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 items-center gap-1 text-sm">
            <span className="hidden font-display font-semibold text-muted-foreground sm:inline">
              opentrove-ops
            </span>
            <ChevronRight
              aria-hidden="true"
              className="hidden size-3.5 text-muted-foreground sm:inline"
            />
            <span className="truncate font-medium">{activeTitle(pathname)}</span>
          </div>

          <Badge
            variant="outline"
            className="hidden border-emerald-500/40 bg-emerald-500/10 text-emerald-600 md:inline-flex dark:text-emerald-400"
          >
            SLA 99.98%
          </Badge>

          <div className="ml-auto flex items-center gap-1.5">
            <form onSubmit={submitJump} className="hidden lg:block">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={jump}
                  onChange={(event) => setJump(event.target.value)}
                  placeholder="Jump to AD-ID or city…"
                  aria-label="Jump to a listing or city"
                  className="h-9 w-56 pl-8 xl:w-64"
                />
              </div>
            </form>

            {/* Ops notification bell */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label="Ops alerts">
                  <Bell aria-hidden="true" />
                  {badgeState.queueCount + badgeState.openReports > 0 ? (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-rose-500" />
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64">
                <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Ops queues
                </p>
                <ul className="space-y-1 text-sm">
                  <li>
                    <Link
                      href="/admin/moderation"
                      className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent"
                    >
                      Moderation queue
                      <Badge variant="secondary">{badgeState.queueCount}</Badge>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/listings?status=flagged"
                      className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent"
                    >
                      Flagged listings
                      <Badge variant="secondary">{badgeState.flagged}</Badge>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/reports"
                      className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent"
                    >
                      Open reports
                      <Badge variant="secondary">{badgeState.openReports}</Badge>
                    </Link>
                  </li>
                </ul>
              </PopoverContent>
            </Popover>

            <ThemeToggle />

            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={exportCsv}
            >
              <Download aria-hidden="true" className="size-4" />
              Export CSV
            </Button>

            <Button asChild variant="outline" size="sm">
              <Link href="/explore">
                <Gauge aria-hidden="true" className="size-4" />
                Storefront
              </Link>
            </Button>
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
