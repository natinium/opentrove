"use client";

import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

/**
 * Light/Dark switcher for the Deep Nebula theme. The deep theme is the
 * opentrove default, so the toggle starts in "dark" mode.
 */
export function ThemeToggle({ className }: Readonly<{ className?: string }>) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "group inline-flex h-9 w-9 items-center justify-center gap-2 rounded-full border border-border/60",
        "bg-background/60 text-foreground/80 backdrop-blur transition-colors",
        "hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
    >
      {isDark ? (
        <Sun aria-hidden="true" className="size-4 transition-transform group-hover:rotate-12" />
      ) : (
        <Moon aria-hidden="true" className="size-4 transition-transform group-hover:-rotate-12" />
      )}
      <span className="sr-only">Toggle Deep Nebula theme</span>
    </button>
  );
}
