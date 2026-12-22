"use client";

/**
 * `opentrove-ops` shell (v2, Phase 9B): official shadcn `<Sidebar>`
 * primitives (`collapsible="icon"`, `variant="inset"`, `<SidebarRail>`,
 * 7-day `sidebar_state` cookie persistence, built-in mobile Sheet) keeping
 * all v1 telemetry — the 4 grouped nav sections, live urgent badges, and
 * the Trust Engine status tile. `<SidebarInset>` hosts the sticky header:
 * sidebar trigger (⌘B), breadcrumbs, measured SLA pill, the ⌘K palette
 * trigger, theme toggle, CSV export, ops bell, and the storefront link.
 */
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  Download,
  Gauge,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  Webhook,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  KeyboardShortcutsDialog,
  useKeyboardShortcuts,
} from "@/components/admin/keyboard-shortcuts-dialog";
import {
  OpsCommandPalette,
  pushRecentView,
  useCommandPalette,
} from "@/components/admin/ops-command-palette";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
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

/** Humanized SLA seconds for the measured pill ("45s", "3m", "1h 12m"). */
function formatSlaSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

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
  defaultOpen = true,
  children,
}: Readonly<{
  user: AdminShellUser;
  role: string;
  defaultOpen?: boolean;
  children: ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { open: shortcutsOpen, setOpen: setShortcutsOpen } = useKeyboardShortcuts();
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

  useCommandPalette(() => setPaletteOpen(true));

  // Track the visited module for the ⌘K palette's "Recent views" section.
  useEffect(() => {
    pushRecentView(activeTitle(pathname), pathname);
  }, [pathname]);

  const signOut = async () => {
    await authClient.signOut();
    router.push("/explore");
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

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <Sidebar collapsible="icon" variant="inset">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild size="lg" tooltip="opentrove-ops">
                  <Link href="/admin">
                    <OpenTroveLogo className="size-7" tag="Ops" />
                    <div className="flex flex-col leading-tight">
                      <p className="font-display text-sm font-bold text-white">opentrove-ops</p>
                      <p className="text-[11px] text-indigo-300/70">Admin Control Plane</p>
                    </div>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>

          <SidebarContent>
            {NAV_SECTIONS.map((section) => (
              <SidebarGroup key={section.label}>
                <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {section.items.map((item) => {
                      const active = pathname === item.href;
                      const badge = item.badge?.(badgeState);
                      return (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                            <Link href={item.href}>
                              <item.icon aria-hidden="true" />
                              <span>{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                          {item.badge && overviewPending ? (
                            <Skeleton className="absolute top-1.5 right-1.5 size-4 rounded-full" />
                          ) : item.badge && badge !== undefined && badge > 0 ? (
                            <SidebarMenuBadge className="justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                              {badge}
                            </SidebarMenuBadge>
                          ) : null}
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}

            <SidebarSeparator className="mx-2 bg-white/10" />

            {/* Trust engine + DB health status tile */}
            <SidebarGroup>
              <SidebarGroupContent>
                <div className="group-data-[collapsible=icon]:hidden rounded-xl bg-white/5 p-3 text-xs">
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
                {/* Icon-mode trust tile: the gauge alone stays visible. */}
                <div className="hidden group-data-[collapsible=icon]:flex justify-center">
                  <Gauge aria-label="Trust Engine active" className="size-4 text-emerald-400" />
                </div>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarRail />
        </Sidebar>

        <SidebarInset>
          {/* Sticky admin top navbar */}
          <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
            <SidebarTrigger aria-label="Toggle sidebar" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:block">
                  <BreadcrumbPage className="text-muted-foreground">opentrove-ops</BreadcrumbPage>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{activeTitle(pathname)}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            {/* 9C-5: measured SLA pill (median decision time + queue depth)
                from the overview payload — never a vanity number. */}
            {overview ? (
              <Badge
                variant="outline"
                data-testid="sla-pill"
                className={cn(
                  "hidden md:inline-flex",
                  (overview.moderationSla.pendingOver24h ?? 0) > 0
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                )}
              >
                {overview.moderationSla.medianDecisionSeconds !== null
                  ? `Median decision ${formatSlaSeconds(overview.moderationSla.medianDecisionSeconds)}`
                  : "No decisions yet"}
                {" \u00b7 "}
                queue {overview.moderationSla.depth}
              </Badge>
            ) : null}

            <div className="ml-auto flex items-center gap-1.5">
              {/* ⌘K palette trigger (replaces the v1 quick-jump form) */}
              <Button
                variant="outline"
                size="sm"
                className="hidden h-8 gap-2 pr-1.5 font-normal text-muted-foreground lg:inline-flex"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open ops command palette"
              >
                <Search aria-hidden="true" className="size-3.5" />
                <span className="hidden xl:inline">Search ops…</span>
                <kbd className="pointer-events-none ml-1 inline-flex select-none items-center gap-0.5 rounded border border-border bg-muted px-1 font-mono text-[10px] font-semibold">
                  ⌘K
                </kbd>
              </Button>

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
        </SidebarInset>

        <OpsCommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          onShowShortcuts={() => setShortcutsOpen(true)}
        />
        <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      </SidebarProvider>
    </TooltipProvider>
  );
}
