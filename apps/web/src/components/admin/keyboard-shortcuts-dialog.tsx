"use client";

/**
 * Global admin Keyboard Shortcuts help dialog (opened by `?` anywhere in
 * `/admin/*`, or from the ⌘K palette's quick actions). Also exports the
 * shared `useKeyboardShortcuts` hook and the `isTypingTarget` guard the
 * triage layer reuses so single-key shortcuts never fire while an admin is
 * typing in inputs, textareas, selects, or contenteditable surfaces.
 */
import { Keyboard } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const SHORTCUT_GROUPS: Array<{
  heading: string;
  rows: Array<{ keys: string; description: string }>;
}> = [
  {
    heading: "Global",
    rows: [
      { keys: "⌘K", description: "Open the ops command palette" },
      { keys: "⌘B", description: "Collapse / expand the sidebar" },
      { keys: "?", description: "Show this shortcuts help" },
    ],
  },
  {
    heading: "Tables",
    rows: [
      { keys: "↑ / ↓", description: "Move row focus" },
      { keys: "Enter", description: "Open the focused row's inspector sheet" },
      { keys: "Space", description: "Toggle the focused row's selection" },
      { keys: "Esc", description: "Close the sheet / clear bulk selection" },
      { keys: "Backspace", description: "Remove a focused filter chip" },
    ],
  },
  {
    heading: "Moderation triage",
    rows: [
      { keys: "J / K", description: "Next / previous queue item" },
      { keys: "A", description: "Approve the focused listing" },
      { keys: "R", description: "Reject the focused listing (reason dialog)" },
      { keys: "F", description: "Flag the focused listing" },
      { keys: "S", description: "Toggle spotlight" },
      { keys: "D", description: "Mark duplicate → pick canonical AD-####" },
    ],
  },
];

/** True while keyboard focus sits inside an element that owns these keys. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest(
    "input, textarea, select, button, a, [role='checkbox'], [contenteditable='true'], [contenteditable]",
  );
}

/**
 * `?` opens the shortcuts help from anywhere in `/admin/*` (suppressed
 * while typing). Returns the controlled open state so the palette's
 * quick action can share the same dialog.
 */
export function useKeyboardShortcuts() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "?" && !(event.key === "/" && event.shiftKey)) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return { open, setOpen };
}

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: React.ReactNode;
}>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children ? children : null}
      <DialogContent className="max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard aria-hidden="true" className="size-4" />
            Keyboard shortcuts
          </DialogTitle>
          <DialogDescription>
            Linear-grade triage speed — every admin surface answers the same keys.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {group.heading}
              </p>
              <ul className="space-y-1">
                {group.rows.map((row) => (
                  <li key={row.keys} className="flex items-center gap-3 text-sm">
                    <kbd className="inline-flex min-w-14 items-center justify-center rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold">
                      {row.keys}
                    </kbd>
                    <span className="text-muted-foreground">{row.description}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Convenience wrapper: self-managed `?` shortcut + dialog. */
export function KeyboardShortcutsHelp() {
  const { open, setOpen } = useKeyboardShortcuts();
  return (
    <KeyboardShortcutsDialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="sr-only">
          Keyboard shortcuts
        </button>
      </DialogTrigger>
    </KeyboardShortcutsDialog>
  );
}
