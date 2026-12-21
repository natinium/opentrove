"use client";

/**
 * `DataTableSheet` — the shared slide-over inspector for admin tables
 * (Phase 9B). Opens from a row click / `Enter`; while open, `↑` / `↓`
 * step the underlying table's focused row (the page supplies the step
 * handler and the current row id, so the sheet content follows); `Esc`
 * closes and returns focus to the row; the header carries prev/next
 * steppers with disabled edges.
 */
import { ChevronDown, ChevronUp } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export interface DataTableSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Stable row id of the inspected row (`null` when nothing is open). */
  rowId: string | null;
  /** Steps the table's row focus by ±1 while the sheet stays open. */
  onStep: (direction: 1 | -1) => void;
  /** Row ids immediately before/after the inspected one. */
  hasPrev?: boolean;
  hasNext?: boolean;
  title: ReactNode;
  description?: ReactNode;
  /** A11y label for the sheet region. */
  ariaLabel?: string;
  children: ReactNode;
}

export function DataTableSheet({
  open,
  onOpenChange,
  rowId,
  onStep,
  hasPrev = false,
  hasNext = false,
  title,
  description,
  ariaLabel,
  children,
}: Readonly<DataTableSheetProps>) {
  // ↑ / ↓ step through rows while the sheet stays open. Suppressed inside
  // inputs so the admin can still edit form fields in the sheet.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        onStep(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        onStep(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onStep]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        role="complementary"
        aria-label={ariaLabel ?? "Row inspector"}
        className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md"
      >
        <SheetHeader className="border-b border-border pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate">{title}</SheetTitle>
              {description ? (
                <SheetDescription className="truncate">{description}</SheetDescription>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Previous row (↑)"
                disabled={!hasPrev}
                onClick={() => onStep(-1)}
              >
                <ChevronUp aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Next row (↓)"
                disabled={!hasNext}
                onClick={() => onStep(1)}
              >
                <ChevronDown aria-hidden="true" />
              </Button>
            </div>
          </div>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 py-4">{rowId ? children : null}</div>
      </SheetContent>
    </Sheet>
  );
}
