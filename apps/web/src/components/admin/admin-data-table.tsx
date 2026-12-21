"use client";

/**
 * `AdminDataTable` — the shared `@tanstack/react-table` **v9** wrapper behind
 * every module table in the ops plane (v2, Phase 9B).
 *
 * v9 architecture: explicit opt-in `tableFeatures` + `create*RowModel` slots,
 * controlled per-slice state, logical column pinning (`start`/`end`).
 *
 * - Sortable headers (ArrowUpDown / ArrowUp / ArrowDown) with optional
 *   manual (server-driven) sorting.
 * - Logical column pinning: `__select` pinned to the start, an optional
 *   actions column pinned to the end, with sticky cells, opaque
 *   backgrounds, and crisp separator shadows in both themes.
 * - Toolbar: controlled search input (debounced), DiceUI `Faceted` popovers
 *   (multi/single, searchable, live counts) or classic `<Select>` facets,
 *   removable filter chips (`Backspace` on a focused chip removes it), a
 *   Reset button, and free-form toolbar extras.
 * - Column visibility picker over every non-pinned column.
 * - Standard / Compact row density toggle.
 * - Row selection with a DiceUI `ActionBar` floating bulk bar
 *   (`"{n} selected"`, `Esc` clears the selection).
 * - Keyboard row navigation: `↑`/`↓` move row focus, `Enter` activates the
 *   focused row (`onRowActivate`), `Space` toggles its checkbox — all
 *   suppressed while focus is inside inputs/buttons/links.
 * - Pagination footer (`X–Y of Total`, page size 5/10/25/50, Prev/Next) in
 *   both client and server-paginated modes.
 * - `aria-live="polite"` result summary ("Showing X of Y results, page P of
 *   T") stabilized after 500 ms.
 */
import {
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnPinningState,
  type ColumnVisibilityState,
  columnFilteringFeature,
  columnPinningFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  globalFilteringFeature,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Columns3,
  RotateCcw,
  Rows3,
  Search,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarSelection,
} from "@/components/ui/action-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Faceted,
  FacetedClear,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger,
} from "@/components/ui/faceted";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Shared v9 feature registration for every admin table (static, tree-shakeable). */
const adminTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  columnVisibilityFeature,
  columnPinningFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

/** The feature union every admin table runs with. */
export type AdminTableFeatures = typeof adminTableFeatures;

/**
 * Column-def type pre-bound to the admin feature set. Pages use this alias
 * instead of raw `ColumnDef` so the v9 generics stay one line deep.
 */
export type AdminTableColumnDef<TData extends RowData, TValue = unknown> = ColumnDef<
  AdminTableFeatures,
  TData,
  TValue
>;

const SELECTION_COLUMN_ID = "__select";

/** One toolbar facet (controlled by the parent page). */
export interface AdminTableFacet {
  id: string;
  label: string;
  /** Currently selected value (undefined = all). */
  value?: string;
  options: Array<{ label: string; value: string }>;
  /** Live option counts provided by the API (shown inside `Faceted` popovers). */
  counts?: Record<string, number>;
  onChange: (value: string | undefined) => void;
}

/**
 * Toolbar search box. With `onChange` the search is controlled (server
 * round trips); with only a placeholder it filters client-side over every
 * cell of each row.
 */
export interface AdminTableSearch {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}

/** Server-driven sorting (single column). */
export interface AdminTableSorting {
  id: string;
  desc: boolean;
}

export interface AdminDataTableProps<TData extends RowData> {
  columns: AdminTableColumnDef<TData>[];
  data: TData[];
  isLoading?: boolean;
  /** Toolbar: controlled debounced search (server mode). */
  search?: AdminTableSearch;
  /** Toolbar: facet dropdowns / faceted popovers. */
  facets?: AdminTableFacet[];
  /** Toolbar: Reset button handler (clears search + facets). */
  onReset?: () => void;
  /** Extra toolbar content (page-specific buttons). */
  toolbarExtra?: ReactNode;
  /** Stable row id; providing it enables selection, keyboard nav + bulk actions. */
  getRowId?: (row: TData) => string;
  /** Renders the bulk actions inside the floating ActionBar. */
  bulkActions?: (selectedIds: string[], clear: () => void) => ReactNode;
  /** Notifies the page whenever the row selection changes. */
  onSelectionChange?: (selectedIds: string[]) => void;
  /** Column id pinned to the logical end (e.g. the row-actions column). */
  pinnedEndColumnId?: string;
  /** Enter on a focused row (keyboard navigation). */
  onRowActivate?: (rowId: string) => void;
  /** Server pagination (omit for client-side pagination). */
  serverPagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
  };
  /** Server sorting (omit for client-side sorting). */
  serverSorting?: AdminTableSorting | null;
  onServerSortingChange?: (sorting: AdminTableSorting | null) => void;
  /** Client-mode initial sort. */
  initialSorting?: SortingState;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Accessible table label. */
  ariaLabel?: string;
}

const PAGE_SIZES = [5, 10, 25, 50] as const;

/** True while keyboard focus sits inside an element that owns these keys. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest(
    "input, textarea, select, button, a, [role='checkbox'], [contenteditable='true'], [contenteditable]",
  );
}

export function AdminDataTable<TData extends RowData>({
  columns,
  data,
  isLoading = false,
  search,
  facets,
  onReset,
  toolbarExtra,
  getRowId,
  bulkActions,
  onSelectionChange,
  pinnedEndColumnId,
  onRowActivate,
  serverPagination,
  serverSorting,
  onServerSortingChange,
  initialSorting,
  emptyTitle = "Nothing here yet",
  emptyDescription = "No rows match the current filters.",
  ariaLabel = "Admin data table",
}: Readonly<AdminDataTableProps<TData>>) {
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [clientSorting, setClientSorting] = useState<SortingState>(initialSorting ?? []);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
  const [compact, setCompact] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [searchDraft, setSearchDraft] = useState("");
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Server search is debounced; client search filters the table directly.
  const isServerSearch = search?.onChange !== undefined;
  useEffect(() => {
    if (isServerSearch) setSearchDraft(search?.value ?? "");
  }, [isServerSearch, search?.value]);

  // Mirror the selection upward so pages can drive their bulk mutations.
  useEffect(() => {
    onSelectionChange?.(Object.keys(rowSelection).filter((id) => rowSelection[id]));
  }, [rowSelection, onSelectionChange]);

  // Debounce the controlled search box (server round trips).
  useEffect(() => {
    if (!search || !isServerSearch) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (searchDraft !== (search.value ?? "")) search.onChange?.(searchDraft);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchDraft, search, isServerSearch]);
  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const hasServerPagination = serverPagination !== undefined;
  const hasServerSorting = serverSorting !== undefined;
  const enablePinning = !!getRowId || !!pinnedEndColumnId;

  const selectionColumn = useMemo<AdminTableColumnDef<TData> | null>(() => {
    if (!getRowId) return null;
    return {
      id: SELECTION_COLUMN_ID,
      enableHiding: false,
      enablePinning: true,
      enableSorting: false,
      header: ({ table }) => {
        const allSelected = table.getIsAllPageRowsSelected();
        const someSelected = table.getIsSomePageRowsSelected();
        return (
          <Checkbox
            aria-label="Select all rows on this page"
            checked={allSelected || (someSelected && "indeterminate")}
            onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
          />
        );
      },
      cell: ({ row }) => (
        <Checkbox
          aria-label={`Select row ${getRowId(row.original)}`}
          checked={row.getIsSelected()}
          onCheckedChange={(checked) => row.toggleSelected(checked === true)}
        />
      ),
    };
  }, [getRowId]);

  const tableColumns = useMemo(
    () => (selectionColumn ? [selectionColumn, ...columns] : columns),
    [columns, selectionColumn],
  );

  // Controlled pagination/sorting state shared by both server and client modes.
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const table = useTable({
    features: adminTableFeatures,
    data,
    columns: tableColumns,
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
    enableRowSelection: getRowId !== undefined,
    enableColumnPinning: enablePinning,
    ...((selectionColumn || pinnedEndColumnId
      ? {
          columnPinning: {
            start: selectionColumn ? [SELECTION_COLUMN_ID] : [],
            end: pinnedEndColumnId ? [pinnedEndColumnId] : [],
          } satisfies ColumnPinningState,
        }
      : {}) as Pick<{ columnPinning: ColumnPinningState }, "columnPinning">),
    manualPagination: hasServerPagination,
    manualSorting: hasServerSorting,
    manualFiltering: hasServerSorting,
    globalFilterFn: (row, _columnId, filterValue) =>
      JSON.stringify(row.original as unknown)
        .toLowerCase()
        .includes(String(filterValue).toLowerCase()),
    pageCount: hasServerPagination
      ? Math.max(1, Math.ceil(serverPagination.total / serverPagination.pageSize))
      : undefined,
    state: {
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination: hasServerPagination
        ? {
            pageIndex: Math.max(0, serverPagination.page - 1),
            pageSize: serverPagination.pageSize,
          }
        : pagination,
      globalFilter: isServerSearch ? undefined : searchDraft,
      sorting: hasServerSorting ? (serverSorting ? [serverSorting] : []) : clientSorting,
    },
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: hasServerPagination
      ? (updater) => {
          const next =
            typeof updater === "function"
              ? updater({
                  pageIndex: serverPagination.page - 1,
                  pageSize: serverPagination.pageSize,
                })
              : updater;
          if (next.pageSize !== serverPagination.pageSize) {
            serverPagination.onPageSizeChange?.(next.pageSize);
          }
          serverPagination.onPageChange(next.pageIndex + 1);
        }
      : setPagination,
    onGlobalFilterChange: isServerSearch ? undefined : setSearchDraft,
    ...(hasServerSorting
      ? {
          onSortingChange: (updater) => {
            const next =
              typeof updater === "function"
                ? updater(serverSorting ? [serverSorting] : [])
                : updater;
            const first = next[0];
            onServerSortingChange?.(first ? { id: first.id, desc: first.desc } : null);
          },
        }
      : { onSortingChange: setClientSorting }),
  });

  const rows = table.getRowModel().rows;
  const selectableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide() && column.id !== SELECTION_COLUMN_ID);

  // Footer range ("X–Y of Total").
  const total = hasServerPagination
    ? serverPagination.total
    : table.getFilteredRowModel().rows.length;
  const pageIndex = hasServerPagination
    ? serverPagination.page - 1
    : table.state.pagination.pageIndex;
  const pageSize = hasServerPagination
    ? serverPagination.pageSize
    : table.state.pagination.pageSize;
  const rangeStart = total === 0 ? 0 : pageIndex * pageSize + 1;
  const rangeEnd = Math.min((pageIndex + 1) * pageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  // Stabilized live-region summary (500 ms).
  useEffect(() => {
    const timer = setTimeout(() => {
      setAnnouncement(
        total === 0
          ? "Showing 0 results"
          : `Showing ${rangeStart} to ${rangeEnd} of ${total} results, page ${pageIndex + 1} of ${pageCount}`,
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [rangeStart, rangeEnd, total, pageIndex, pageCount]);

  const goToPage = (page: number) => {
    if (hasServerPagination) {
      serverPagination.onPageChange(Math.min(Math.max(1, page), pageCount));
    } else {
      table.setPageIndex(Math.max(0, page - 1));
    }
  };

  const changePageSize = (size: number) => {
    if (hasServerPagination) {
      serverPagination.onPageSizeChange?.(size);
      serverPagination.onPageChange(1);
    } else {
      table.setPageSize(size);
    }
  };

  // --- Keyboard row navigation -------------------------------------------
  const moveRowFocus = (index: number) => {
    if (rows.length === 0) return;
    const clamped = Math.max(0, Math.min(rows.length - 1, index));
    const rowId = rows[clamped]?.id;
    if (!rowId) return;
    setFocusedRowId(rowId);
    rowRefs.current.get(rowId)?.focus();
  };

  const onTableKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!getRowId || rows.length === 0) return;
    if (isTypingTarget(event.target)) return;
    const currentIndex = focusedRowId ? rows.findIndex((row) => row.id === focusedRowId) : -1;
    switch (event.key) {
      case "ArrowDown":
      case "j": {
        event.preventDefault();
        moveRowFocus(currentIndex + 1);
        break;
      }
      case "ArrowUp":
      case "k": {
        event.preventDefault();
        moveRowFocus(currentIndex <= 0 ? 0 : currentIndex - 1);
        break;
      }
      case "Home": {
        event.preventDefault();
        moveRowFocus(0);
        break;
      }
      case "End": {
        event.preventDefault();
        moveRowFocus(rows.length - 1);
        break;
      }
      case "Enter": {
        if (currentIndex >= 0 && focusedRowId) {
          event.preventDefault();
          onRowActivate?.(focusedRowId);
        }
        break;
      }
      case " ": {
        if (currentIndex >= 0 && focusedRowId) {
          event.preventDefault();
          const row = table.getRow(focusedRowId);
          if (row) row.toggleSelected(!row.getIsSelected());
        }
        break;
      }
      default:
        break;
    }
  };

  // --- Removable filter chips --------------------------------------------
  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
  }> = [];
  if (search?.value) {
    activeChips.push({
      key: "q",
      label: `“${search.value}”`,
      onRemove: () => {
        setSearchDraft("");
        search.onChange?.("");
      },
    });
  }
  for (const facet of facets ?? []) {
    if (!facet.value) continue;
    const option = facet.options.find((candidate) => candidate.value === facet.value);
    activeChips.push({
      key: facet.id,
      label: `${facet.label}: ${option?.label ?? facet.value}`,
      onRemove: () => facet.onChange(undefined),
    });
  }

  const removeChip = (chip: (typeof activeChips)[number]) => {
    chip.onRemove();
    setFocusedRowId(null);
  };

  const cellPadding = compact ? "px-3 py-1.5" : "px-3 py-3";

  /** Sticky positioning classes for pinned cells (logical start/end). */
  const pinClass = (pin: "start" | "end" | false) => {
    if (!pin) return undefined;
    return cn(
      "sticky z-20 bg-background group-hover/row:bg-muted/30 group-data-[state=selected]/row:bg-muted/50",
      pin === "start"
        ? "start-0 shadow-[1px_0_0_0_var(--border)]"
        : "end-0 shadow-[-1px_0_0_0_var(--border)]",
    );
  };

  const headerPinClass = (pin: "start" | "end" | false) => {
    if (!pin) return undefined;
    return cn(
      "sticky z-30 bg-muted",
      pin === "start"
        ? "start-0 shadow-[1px_0_0_0_var(--border)]"
        : "end-0 shadow-[-1px_0_0_0_var(--border)]",
    );
  };

  const cellIsPinned = (columnId: string): "start" | "end" | false => {
    if (selectionColumn && columnId === SELECTION_COLUMN_ID) return "start";
    if (pinnedEndColumnId && columnId === pinnedEndColumnId) return "end";
    return false;
  };

  return (
    <div className="space-y-3">
      <p aria-live="polite" aria-atomic="true" className="sr-only" role="status">
        {announcement}
      </p>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {search ? (
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={search.placeholder ?? "Search…"}
              aria-label={search.placeholder ?? "Search table"}
              className="h-9 pl-8"
            />
          </div>
        ) : null}
        {facets?.map((facet) =>
          facet.counts ? (
            <Faceted
              key={facet.id}
              value={facet.value}
              onValueChange={(next) => facet.onChange(next as string | undefined)}
            >
              <FacetedTrigger asChild>
                <Button variant="outline" size="sm" className="h-9" aria-label={facet.label}>
                  {facet.value
                    ? (facet.options.find((option) => option.value === facet.value)?.label ??
                      facet.value)
                    : facet.label}
                  <ChevronDown aria-hidden="true" className="ml-1 size-3.5 opacity-60" />
                </Button>
              </FacetedTrigger>
              <FacetedContent className="w-52">
                <FacetedInput placeholder={`Search ${facet.label.toLowerCase()}…`} />
                <FacetedList>
                  <FacetedGroup>
                    {facet.options.map((option) => (
                      <FacetedItem key={option.value} value={option.value}>
                        <FacetedItemIndicator>
                          {facet.counts?.[option.value] !== undefined ? (
                            <span className="tabular-nums opacity-60">
                              {facet.counts[option.value]}
                            </span>
                          ) : null}
                        </FacetedItemIndicator>
                        <span>{option.label}</span>
                      </FacetedItem>
                    ))}
                  </FacetedGroup>
                </FacetedList>
                <FacetedEmpty>No matches.</FacetedEmpty>
                <FacetedClear />
              </FacetedContent>
            </Faceted>
          ) : (
            <Select
              key={facet.id}
              value={facet.value ?? "all"}
              onValueChange={(value) => facet.onChange(value === "all" ? undefined : value)}
            >
              <SelectTrigger size="sm" className="h-9 w-auto" aria-label={facet.label}>
                <SelectValue placeholder={facet.label} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{facet.label}: All</SelectItem>
                {facet.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ),
        )}
        {onReset ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() => {
              setSearchDraft("");
              onReset();
            }}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Reset
          </Button>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {toolbarExtra}

          {/* Row density toggle */}
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            aria-pressed={compact}
            onClick={() => setCompact((value) => !value)}
          >
            <Rows3 aria-hidden="true" className="size-4" />
            {compact ? "Compact" : "Standard"}
          </Button>

          {/* Column visibility picker */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9">
                <Columns3 aria-hidden="true" className="size-4" />
                Columns
                <ChevronDown aria-hidden="true" className="size-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {selectableColumns.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsVisible()}
                  onCheckedChange={(checked) => column.toggleVisibility(checked === true)}
                  onSelect={(event) => event.preventDefault()}
                >
                  {typeof column.columnDef.header === "string"
                    ? column.columnDef.header
                    : column.id}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Removable active filter chips */}
      {activeChips.length > 0 ? (
        <ul aria-label="Active filters" className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <li key={chip.key}>
              <button
                type="button"
                className="group inline-flex h-7 items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 text-xs font-medium transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                aria-label={`Remove filter ${chip.label}`}
                onClick={() => removeChip(chip)}
                onKeyDown={(event) => {
                  if (event.key === "Backspace" || event.key === "Delete") {
                    event.preventDefault();
                    removeChip(chip);
                  }
                }}
              >
                <span className="max-w-40 truncate">{chip.label}</span>
                <X aria-hidden="true" className="size-3 opacity-60 group-hover:opacity-100" />
              </button>
            </li>
          ))}
          {onReset ? (
            <li>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setSearchDraft("");
                  onReset();
                }}
              >
                Clear all
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}

      {/* Table */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: composite keyboard row navigation over the table body */}
      <div className="overflow-x-auto rounded-xl border border-border" onKeyDown={onTableKeyDown}>
        <table aria-label={ariaLabel} className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const pin = cellIsPinned(header.column.id);
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className={cn(
                        "border-b border-border px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                        headerPinClass(pin),
                      )}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : canSort
                              ? "none"
                              : undefined
                      }
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          className="flex items-center gap-1 transition-colors hover:text-foreground"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === "asc" ? (
                            <ArrowUp aria-hidden="true" className="size-3" />
                          ) : sorted === "desc" ? (
                            <ArrowDown aria-hidden="true" className="size-3" />
                          ) : (
                            <ArrowUpDown aria-hidden="true" className="size-3 opacity-50" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
                <tr key={`skeleton-${index}`} className="border-b border-border/60 last:border-0">
                  {tableColumns.map((_column, cellIndex) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
                    <td key={`cell-${cellIndex}`} className="px-3 py-3">
                      <Skeleton className="h-4 w-full max-w-24" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={tableColumns.length} className="px-3 py-12 text-center">
                  <p className="font-display font-semibold">{emptyTitle}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{emptyDescription}</p>
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  ref={(node) => {
                    if (node) rowRefs.current.set(row.id, node);
                    else rowRefs.current.delete(row.id);
                  }}
                  data-row-id={row.id}
                  tabIndex={getRowId ? -1 : undefined}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                  aria-selected={focusedRowId === row.id || undefined}
                  data-row-focused={focusedRowId === row.id ? "true" : undefined}
                  onFocus={() => setFocusedRowId(row.id)}
                  className={cn(
                    "group/row border-b border-border/60 outline-none transition-colors last:border-0 hover:bg-muted/30",
                    focusedRowId === row.id && "bg-muted/40",
                  )}
                >
                  {row.getVisibleCells().map((cell) => {
                    const pin = cellIsPinned(cell.column.id);
                    return (
                      <td key={cell.id} className={cn("align-middle", cellPadding, pinClass(pin))}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* DiceUI ActionBar — floating bulk toolbar */}
      {bulkActions && getRowId ? (
        <ActionBar
          open={selectedIds.length > 0}
          onOpenChange={(open) => {
            if (!open) setRowSelection({});
          }}
          side="bottom"
          align="center"
        >
          <ActionBarSelection>{selectedIds.length} selected</ActionBarSelection>
          <ActionBarGroup className="flex items-center gap-2">
            {bulkActions(selectedIds, () => setRowSelection({}))}
          </ActionBarGroup>
          <ActionBarClose aria-label="Clear selection" />
        </ActionBar>
      ) : null}

      {/* Pagination footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>{total === 0 ? "0 rows" : `${rangeStart}–${rangeEnd} of ${total}`}</span>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs">Rows</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => changePageSize(Number(value))}
            >
              <SelectTrigger size="sm" className="h-8 w-[4.5rem]" aria-label="Rows per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Previous page"
            disabled={pageIndex <= 0}
            onClick={() => goToPage(pageIndex)}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Button>
          <span className="tabular-nums">
            {pageIndex + 1} / {pageCount}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Next page"
            disabled={pageIndex + 1 >= pageCount}
            onClick={() => goToPage(pageIndex + 2)}
          >
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
