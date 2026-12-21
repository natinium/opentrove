"use client";

/**
 * `SavedViewsBar` — quick operational presets + per-admin saved views for
 * the admin tables (Phase 9B). Presets navigate to curated module URLs;
 * "Save Current View" stores the current URL under a name in
 * `localStorage["opentrove-admin-views"]` (per module), and "Copy View URL"
 * puts the current deep link on the clipboard for sharing.
 */
import { BookmarkPlus, Copy, Star, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const VIEWS_KEY = "opentrove-admin-views";

export interface SavedView {
  name: string;
  path: string;
}

/** Curated presets per admin module. */
const PRESETS: Record<string, Array<{ label: string; path: string }>> = {
  moderation: [
    { label: "High-Risk Flagged (0–49)", path: "/admin/moderation?status=flagged&maxRisk=49" },
    { label: "Pending Queue", path: "/admin/moderation?status=pending" },
    { label: "All Items", path: "/admin/moderation" },
  ],
  listings: [
    { label: "Spotlighted", path: "/admin/listings?sort=createdAt.desc" },
    { label: "Expired / Paused", path: "/admin/listings?status=paused" },
    { label: "Newest", path: "/admin/listings?sort=createdAt.desc" },
  ],
};

function readViews(module: string): SavedView[] {
  try {
    const raw = window.localStorage.getItem(VIEWS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, SavedView[]>) : {};
    return all[module] ?? [];
  } catch {
    return [];
  }
}

function writeViews(module: string, views: SavedView[]) {
  try {
    const raw = window.localStorage.getItem(VIEWS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, SavedView[]>) : {};
    all[module] = views;
    window.localStorage.setItem(VIEWS_KEY, JSON.stringify(all));
  } catch {
    // localStorage unavailable — saved views are best-effort.
  }
}

export function SavedViewsBar({
  module,
  description,
}: Readonly<{ module: "moderation" | "listings"; description?: string }>) {
  const router = useRouter();
  const [saved, setSaved] = useState<SavedView[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    setSaved(readViews(module));
  }, [module]);

  const saveCurrent = () => {
    const path = `${window.location.pathname}${window.location.search}`;
    const trimmed = name.trim();
    if (!trimmed) return;
    const next = [{ name: trimmed, path }, ...saved.filter((view) => view.path !== path)].slice(
      0,
      6,
    );
    writeViews(module, next);
    setSaved(next);
    setName("");
    setNaming(false);
    toast.success(`View “${trimmed}” saved`);
  };

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("View URL copied to clipboard");
    } catch {
      toast.error("Clipboard unavailable");
    }
  };

  const removeView = (view: SavedView) => {
    const next = saved.filter((entry) => entry.path !== view.path);
    writeViews(module, next);
    setSaved(next);
  };

  return (
    <div
      role="toolbar"
      aria-label="Saved views"
      className="mb-3 flex flex-wrap items-center gap-1.5"
    >
      <Star aria-hidden="true" className="size-3.5 text-muted-foreground" />
      {(PRESETS[module] ?? []).map((preset) => (
        <Button
          key={preset.path}
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => router.push(preset.path)}
        >
          {preset.label}
        </Button>
      ))}
      {saved.map((view) => (
        <span
          key={view.path}
          className="inline-flex h-7 items-center overflow-hidden rounded-lg border border-primary/40 bg-primary/5 text-xs"
        >
          <button
            type="button"
            className="h-full px-2 font-medium hover:bg-primary/10"
            onClick={() => router.push(view.path)}
          >
            {view.name}
          </button>
          <button
            type="button"
            aria-label={`Remove saved view ${view.name}`}
            className="h-full px-1 text-muted-foreground hover:text-destructive"
            onClick={() => removeView(view)}
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </span>
      ))}
      {naming ? (
        <span className="inline-flex items-center gap-1">
          <Input
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveCurrent();
              }
              if (event.key === "Escape") setNaming(false);
            }}
            placeholder="View name…"
            aria-label="Saved view name"
            className="h-7 w-36 text-xs"
          />
          <Button size="sm" className="h-7 text-xs" onClick={saveCurrent} disabled={!name.trim()}>
            Save
          </Button>
        </span>
      ) : (
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setNaming(true)}>
          <BookmarkPlus aria-hidden="true" className="size-3.5" />
          Save Current View
        </Button>
      )}
      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void copyUrl()}>
        <Copy aria-hidden="true" className="size-3.5" />
        Copy View URL
      </Button>
      {description ? <span className="sr-only">{description}</span> : null}
    </div>
  );
}
