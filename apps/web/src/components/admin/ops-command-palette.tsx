"use client";

import type { AdminListingsResult } from "@opentrove/client";
/**
 * `⌘K` Ops Command Palette (`cmdk` via `CommandDialog`): navigation across
 * every `/admin/*` module + Storefront/Docs, debounced live listing lookup
 * (AD-#### / title) and user lookup (name/handle/email), quick actions
 * (announcement publisher, inventory CSV export, theme toggle, shortcuts
 * help) and per-user recent views persisted in localStorage.
 */
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Building2,
  Check,
  Download,
  Gauge,
  LayoutDashboard,
  ListChecks,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Tags,
  Users,
  Webhook,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTheme } from "@/components/theme/theme-provider";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { api } from "@/lib/api-client";
import { DOCS_URL } from "@/lib/site";

interface PaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShowShortcuts: () => void;
}

const NAV_ITEMS = [
  { label: "Bento Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Live Analytics", href: "/admin/analytics", icon: BarChart3 },
  { label: "Moderation Queue", href: "/admin/moderation", icon: ListChecks },
  { label: "All Inventory", href: "/admin/listings", icon: Boxes },
  { label: "Abuse Reports", href: "/admin/reports", icon: ShieldCheck },
  { label: "Categories & Schemas", href: "/admin/categories", icon: Tags },
  { label: "Users & KYC", href: "/admin/users", icon: Users },
  { label: "Billing Ledger", href: "/admin/transactions", icon: Building2 },
  { label: "API & Webhooks", href: "/admin/webhooks", icon: Webhook },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: ArrowLeftRight },
  { label: "Platform Rules", href: "/admin/settings", icon: Settings },
] as const;

const RECENT_KEY = "opentrove-admin-recent";
const RECENT_LIMIT = 4;

/** Persists a visited module label for the "Recent views" section. */
export function pushRecentView(label: string, href: string) {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const entries: Array<{ label: string; href: string }> = raw ? JSON.parse(raw) : [];
    const next = [{ label, href }, ...entries.filter((entry) => entry.href !== href)].slice(
      0,
      RECENT_LIMIT,
    );
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // localStorage unavailable — recents are best-effort only.
  }
}

function readRecentViews(): Array<{ label: string; href: string }> {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as Array<{ label: string; href: string }>) : [];
  } catch {
    return [];
  }
}

export function OpsCommandPalette({ open, onOpenChange, onShowShortcuts }: PaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [listingHits, setListingHits] = useState<
    Array<{ publicId: string; title: string; status: string }>
  >([]);
  const [userHits, setUserHits] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [recents, setRecents] = useState<Array<{ label: string; href: string }>>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (open) setRecents(readRecentViews());
  }, [open]);

  const runSearch = useCallback((value: string) => {
    const trimmed = value.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (trimmed.length < 3) {
      setListingHits([]);
      setUserHits([]);
      return;
    }
    debounceRef.current = setTimeout(() => {
      void api.admin
        .listings({ q: trimmed, pageSize: 5 })
        .then((raw) => {
          // `format: "csv"` never flows through the JSON lookup; the guard
          // narrows the SDK's `result | string` union.
          const result: AdminListingsResult = typeof raw === "string" ? { items: [] } : raw;
          setListingHits(
            result.items.slice(0, 5).map((row) => ({
              publicId: row.publicId,
              title: row.title,
              status: row.status,
            })),
          );
        })
        .catch(() => setListingHits([]));
      void api.admin
        .users({ q: trimmed, pageSize: 5 })
        .then((result) => {
          setUserHits(
            result.items.slice(0, 5).map((row) => ({
              id: row.id,
              name: row.name,
              email: row.email,
            })),
          );
        })
        .catch(() => setUserHits([]));
    }, 250);
  }, []);

  const exportCsv = useCallback(() => {
    void fetch("/api/v1/admin/listings?format=csv", { credentials: "same-origin" })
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
  }, []);

  const navigate = useCallback(
    (href: string, label: string) => {
      pushRecentView(label, href);
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router],
  );

  const listingMatchesId = useMemo(() => /^AD-\d+/i.test(query.trim()), [query]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ops command palette"
      description="Search modules, listings, users, and quick actions"
      className="max-w-xl"
    >
      <CommandInput
        placeholder="Search AD-####, users, or modules…"
        value={query}
        onValueChange={(next) => {
          setQuery(next);
          runSearch(next);
        }}
      />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>

        {listingHits.length > 0 ? (
          <CommandGroup heading="Listings">
            {listingHits.map((hit) => (
              <CommandItem
                key={hit.publicId}
                value={`listing-${hit.publicId}`}
                onSelect={() =>
                  navigate(`/admin/listings?q=${encodeURIComponent(hit.publicId)}`, hit.title)
                }
              >
                <Boxes aria-hidden="true" className="text-muted-foreground" />
                <span className="font-mono text-xs font-semibold">{hit.publicId}</span>
                <span className="truncate text-muted-foreground">{hit.title}</span>
                <CommandShortcut className="capitalize">{hit.status}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {userHits.length > 0 ? (
          <CommandGroup heading="Users">
            {userHits.map((hit) => (
              <CommandItem
                key={hit.id}
                value={`user-${hit.id}`}
                onSelect={() =>
                  navigate(`/admin/users?q=${encodeURIComponent(hit.email)}`, hit.name)
                }
              >
                <Users aria-hidden="true" className="text-muted-foreground" />
                <span className="truncate">{hit.name}</span>
                <span className="truncate text-xs text-muted-foreground">{hit.email}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {recents.length > 0 ? (
          <CommandGroup heading="Recent views">
            {recents.map((entry) => (
              <CommandItem
                key={entry.href}
                value={`recent-${entry.href}`}
                onSelect={() => navigate(entry.href, entry.label)}
              >
                <Gauge aria-hidden="true" className="text-muted-foreground" />
                <span>{entry.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        <CommandGroup heading={listingMatchesId ? "Jump" : "Navigation"}>
          {NAV_ITEMS.map((item) => (
            <CommandItem
              key={item.href}
              value={item.label}
              onSelect={() => navigate(item.href, item.label)}
            >
              <item.icon aria-hidden="true" className="text-muted-foreground" />
              <span>{item.label}</span>
            </CommandItem>
          ))}
          <CommandItem
            value="Storefront explore"
            onSelect={() => navigate("/explore", "Storefront")}
          >
            <Gauge aria-hidden="true" className="text-muted-foreground" />
            <span>Storefront</span>
            <CommandShortcut>/explore</CommandShortcut>
          </CommandItem>
          <CommandItem
            value="Docs portal"
            onSelect={() => {
              onOpenChange(false);
              window.open(DOCS_URL, "_blank", "noreferrer");
            }}
          >
            <Search aria-hidden="true" className="text-muted-foreground" />
            <span>Docs portal</span>
            <CommandShortcut>{DOCS_URL.replace(/^https?:\/\//, "")}</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading="Quick actions">
          <CommandItem
            value="Publish announcement"
            onSelect={() => navigate("/admin", "Bento Overview")}
          >
            <Check aria-hidden="true" className="text-muted-foreground" />
            <span>Publish Announcement…</span>
          </CommandItem>
          <CommandItem
            value="Export inventory CSV"
            onSelect={() => {
              onOpenChange(false);
              exportCsv();
            }}
          >
            <Download aria-hidden="true" className="text-muted-foreground" />
            <span>Export Inventory CSV</span>
          </CommandItem>
          <CommandItem
            value="Toggle theme"
            onSelect={() => {
              toggleTheme();
              onOpenChange(false);
              toast.success(theme === "dark" ? "Light Deep Nebula" : "Dark Deep Nebula");
            }}
          >
            {theme === "dark" ? (
              <Sun aria-hidden="true" className="text-muted-foreground" />
            ) : (
              <Moon aria-hidden="true" className="text-muted-foreground" />
            )}
            <span>Toggle Dark / Light theme</span>
          </CommandItem>
          <CommandItem
            value="Keyboard shortcuts"
            onSelect={() => {
              onOpenChange(false);
              onShowShortcuts();
            }}
          >
            <Settings aria-hidden="true" className="text-muted-foreground" />
            <span>Open Keyboard Shortcuts</span>
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

/**
 * Global `⌘K` / `Ctrl+K` opener for the admin plane. The palette itself is
 * owned by `AdminShell`; this hook centralizes the shortcut wiring.
 */
export function useCommandPalette(onOpen: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpen]);
}
