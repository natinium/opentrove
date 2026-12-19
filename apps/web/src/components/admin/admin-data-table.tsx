"use client";

/**
 * `AdminDataTable` — the shared `@tanstack/react-table` v8 wrapper behind
 * every module table in the ops plane.
 *
 * - Sortable headers (ArrowUpDown / ArrowUp / ArrowDown), with an optional
 *   manual (server-driven) sorting mode.
 * - Toolbar: controlled search input (debounced), multi-facet `<Select>`
 *   filters, a Reset button, and free-form toolbar extras.
 * - Column visibility picker over every non-pinned column.
 * - Standard / Compact row density toggle.
 * - Row selection with an animated bulk-action bar (rendered by the page).
 * - Pagination footer (`X–Y of Total`, page size 5/10/25/50, Prev/Next)
 *   in both client and server-paginated modes.
 */
import {
  type ColumnDef,
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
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
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

/** One toolbar facet dropdown (controlled by the parent page). */
export interface AdminTableFacet {
  id: string;
  label: string;
  /** Currently selected value (undefined = all). */
  value?: string;
  options: Array<{ label: string; value: string }>;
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

export interface AdminDataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  /** Toolbar: controlled debounced search (server mode). */
  search?: AdminTableSearch;
  /** Toolbar: facet dropdowns. */
  facets?: AdminTableFacet[];
  /** Toolbar: Reset button handler (clears search + facets). */
  onReset?: () => void;
  /** Extra toolbar content (page-specific buttons). */
  toolbarExtra?: ReactNode;
  /** Stable row id; providing it enables selection + bulk actions. */
  getRowId?: (row: TData) => string;
  /** Renders the bulk action bar for the currently selected ids. */
  bulkActions?: (selectedIds: string[], clear: () => void) => ReactNode;
  /** Notifies the page whenever the row selection changes. */
  onSelectionChange?: (selectedIds: string[]) => void;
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

export function AdminDataTable<TData, TValue>({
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
  serverPagination,
  serverSorting,
  onServerSortingChange,
  initialSorting,
  emptyTitle = "Nothing here yet",
  emptyDescription = "No rows match the current filters.",
  ariaLabel = "Admin data table",
}: Readonly<AdminDataTableProps<TData, TValue>>) {
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [clientSorting, setClientSorting] = useState<SortingState>(initialSorting ?? []);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});
  const [compact, setCompact] = useState(false);
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
  const [searchDraft, setSearchDraft] = useState("");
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

  const selectionColumn = useMemo<ColumnDef<TData, unknown> | null>(() => {
    if (!getRowId) return null;
    return {
      id: "__select",
      enableHiding: false,
      enableSorting: false,
      header: ({ table }) => (
        <Checkbox
          aria-label="Select all rows on this page"
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && "indeterminate")
          }
          onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
        />
      ),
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

  const table = useReactTable({
    data,
    columns: tableColumns,
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: hasServerSorting ? undefined : getSortedRowModel(),
    getFilteredRowModel: hasServerSorting ? undefined : getFilteredRowModel(),
    getPaginationRowModel: hasServerPagination ? undefined : getPaginationRowModel(),
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: setSearchDraft,
    enableRowSelection: getRowId !== undefined,
    manualPagination: hasServerPagination,
    manualSorting: hasServerSorting,
    manualFiltering: hasServerSorting,
    globalFilterFn: (row, _columnId, filterValue) =>
      JSON.stringify(row.original as unknown)
        .toLowerCase()
        .includes(String(filterValue).toLowerCase()),
    state: {
      columnFilters,
      columnVisibility,
      rowSelection,
      ...(isServerSearch ? {} : { globalFilter: searchDraft }),
      ...(hasServerSorting
        ? { sorting: serverSorting ? [serverSorting] : [] }
        : { sorting: clientSorting }),
    },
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
    ...(hasServerPagination
      ? {
          pageCount: Math.max(1, Math.ceil(serverPagination.total / serverPagination.pageSize)),
        }
      : {}),
  });

  const rows = table.getRowModel().rows;
  const selectableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide() && column.id !== "__select");

  // Footer range ("X–Y of Total").
  const total = hasServerPagination
    ? serverPagination.total
    : table.getFilteredRowModel().rows.length;
  const pageIndex = hasServerPagination
    ? serverPagination.page - 1
    : table.getState().pagination.pageIndex;
  const pageSize = hasServerPagination
    ? serverPagination.pageSize
    : table.getState().pagination.pageSize;
  const rangeStart = total === 0 ? 0 : pageIndex * pageSize + 1;
  const rangeEnd = Math.min((pageIndex + 1) * pageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  const goToPage = (page: number) => {
    if (hasServerPagination) {
      serverPagination.onPageChange(Math.min(Math.max(1, page), pageCount));
    } else {
      table.setPageIndex(page - 1);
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

  const cellPadding = compact ? "px-3 py-1.5" : "px-3 py-3";

  return (
    <div className="space-y-3">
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
        {facets?.map((facet) => (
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
        ))}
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

      {/* Bulk action bar */}
      {bulkActions && selectedIds.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2"
        >
          <span className="text-sm font-semibold">{selectedIds.length} selected</span>
          {bulkActions(selectedIds, () => setRowSelection({}))}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-8"
            aria-label="Clear selection"
            onClick={() => setRowSelection({})}
          >
            <X aria-hidden="true" className="size-4" />
            Clear
          </Button>
        </div>
      ) : null}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table aria-label={ariaLabel} className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-3 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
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
                  {tableColumns.map((_, cellIndex) => (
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
                  data-state={row.getIsSelected() ? "selected" : undefined}
                  className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/30"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className={cn("align-middle", cellPadding)}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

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
