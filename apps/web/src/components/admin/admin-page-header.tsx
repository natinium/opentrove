/**
 * Shared ops-page header: module title, one-line description, and
 * right-aligned page actions.
 */
import type { ReactNode } from "react";

export function AdminPageHeader({
  title,
  description,
  actions,
}: Readonly<{ title: string; description: string; actions?: ReactNode }>) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
