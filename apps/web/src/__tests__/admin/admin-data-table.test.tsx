/**
 * AdminDataTable suite (TanStack Table v9): sorting, client search
 * filtering, column visibility picker, density switch, logical column
 * pinning (`__select` start / actions end), removable filter chips
 * (`Backspace` on a focused chip), the 500 ms-stabilized `aria-live`
 * summary, the floating bulk ActionBar, and keyboard row navigation
 * (`↑`/`↓` focus, `Enter` activate, `Space` selection toggle).
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AdminDataTable,
  type AdminDataTableProps,
  type AdminTableColumnDef,
} from "@/components/admin/admin-data-table";

interface Row {
  id: string;
  title: string;
  risk: number;
}

const fixture: Row[] = [
  { id: "AD-1", title: "Alpha camera", risk: 80 },
  { id: "AD-2", title: "Beta laptop", risk: 20 },
  { id: "AD-3", title: "Gamma phone", risk: 55 },
];

function columns(): AdminTableColumnDef<Row>[] {
  return [
    { accessorKey: "id", header: "ID" },
    {
      accessorKey: "title",
      header: "Title",
      cell: ({ row }) => <span>{row.original.title}</span>,
    },
    { accessorKey: "risk", header: "Risk" },
    { accessorKey: "hiddenCol", header: "Secret", enableHiding: true },
    {
      id: "actions",
      header: "",
      enableHiding: false,
      cell: ({ row }) => <button type="button">{row.original.id}</button>,
    },
  ];
}

async function setup(overrides?: Partial<AdminDataTableProps<Row>>) {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const bulkSpy = vi.fn();
  const activateSpy = vi.fn();
  const props: AdminDataTableProps<Row> = {
    columns: columns(),
    data: fixture,
    getRowId: (row: Row) => row.id,
    bulkActions: (ids: string[], clear: () => void) => (
      <button type="button" onClick={() => clear()} data-testid="bulk-fire">
        {ids.length}
      </button>
    ),
    onSelectionChange: bulkSpy,
    onRowActivate: activateSpy,
    ariaLabel: "Test table",
    ...overrides,
  };
  render(<AdminDataTable {...props} />);
  return { user, bulkSpy, activateSpy };
}

function bodyRows(): HTMLElement[] {
  return Array.from(document.querySelectorAll("tbody tr")).filter(
    (row) => !row.querySelector(".animate-pulse") && row.querySelector("td") !== null,
  ) as HTMLElement[];
}

/** Stateful parent so controlled chip removal round-trips like real pages. */
function ChipHarness() {
  const [search, setSearch] = useState("gamma");
  const [status, setStatus] = useState<string | undefined>("flagged");
  return (
    <AdminDataTable
      columns={columns()}
      data={fixture}
      getRowId={(row: Row) => row.id}
      ariaLabel="Test table"
      search={{ value: search, onChange: setSearch, placeholder: "Search…" }}
      facets={[
        {
          id: "status",
          label: "Status",
          value: status,
          options: [
            { label: "Flagged", value: "flagged" },
            { label: "Pending", value: "pending" },
          ],
          onChange: (next) => setStatus(next),
        },
      ]}
    />
  );
}

describe("AdminDataTable", () => {
  afterEach(cleanup);

  it("sorts rows by clicking a sortable header", async () => {
    const { user } = await setup();

    await user.click(screen.getByRole("button", { name: /title/i }));
    const rowsAfter = Array.from(document.querySelectorAll("tbody tr td:nth-child(3)")).map(
      (cell) => cell.textContent,
    );
    expect(rowsAfter).toEqual(["Alpha camera", "Beta laptop", "Gamma phone"]);

    await user.click(screen.getByRole("button", { name: /title/i }));
    const rowsDesc = Array.from(document.querySelectorAll("tbody tr td:nth-child(3)")).map(
      (cell) => cell.textContent,
    );
    expect(rowsDesc).toEqual(["Gamma phone", "Beta laptop", "Alpha camera"]);
  });

  it("filters rows through the client-side search box", async () => {
    const { user } = await setup({ search: { placeholder: "Search…" } });
    const box = screen.getByRole("textbox", { name: /search…/i });
    await user.type(box, "laptop");
    expect(screen.getByText("Beta laptop")).toBeInTheDocument();
    expect(screen.queryByText("Alpha camera")).not.toBeInTheDocument();
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
  });

  it("pins the selection column to the logical start and the actions column to the end", async () => {
    await setup({ pinnedEndColumnId: "actions" });

    const headerCells = Array.from(document.querySelectorAll("thead th")) as HTMLElement[];
    const selectHeader = headerCells.find((cell) => cell.querySelector("[role='checkbox']"));
    const actionsHeader = headerCells.at(-1);
    expect(selectHeader).toBeDefined();
    expect(selectHeader?.className).toContain("sticky");
    expect(selectHeader?.className).toContain("start-0");
    expect(actionsHeader?.className).toContain("sticky");
    expect(actionsHeader?.className).toContain("end-0");

    const firstRow = bodyRows()[0] as HTMLElement;
    const rowCells = Array.from(firstRow.querySelectorAll("td")) as HTMLElement[];
    expect(rowCells[0]?.className).toContain("sticky");
    expect(rowCells[0]?.className).toContain("start-0");
    expect(rowCells.at(-1)?.className).toContain("end-0");
  });

  it("toggles column visibility from the Columns picker", async () => {
    const { user } = await setup();
    const head = () => document.querySelector("thead") as HTMLElement;
    expect(within(head()).getByText("Secret")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /columns/i }));
    const menu = screen.getByRole("menu");
    await user.click(within(menu).getByRole("menuitemcheckbox", { name: "Secret" }));
    // The picker menu stays open (multi-select); scope the assertion to the
    // table header so the open menu item does not collide.
    expect(within(head()).queryByText("Secret")).not.toBeInTheDocument();
  });

  it("switches between standard and compact row density", async () => {
    const { user } = await setup();
    const density = screen.getByRole("button", { name: /standard/i });
    expect(density).toHaveAttribute("aria-pressed", "false");
    await user.click(density);
    expect(screen.getByRole("button", { name: /compact/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("renders removable filter chips and removes them with Backspace", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<ChipHarness />);

    const chipList = screen.getByRole("list", { name: /active filters/i });
    expect(chipList.textContent).toContain("“gamma”");
    expect(chipList.textContent).toContain("Status: Flagged");

    const statusChip = within(chipList).getByRole("button", {
      name: /remove filter status/i,
    }) as HTMLElement;
    statusChip.focus();
    await user.keyboard("{Backspace}");
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /remove filter status/i }),
      ).not.toBeInTheDocument();
    });

    const searchChip = screen.getByRole("button", { name: /remove filter “/i });
    await user.click(searchChip);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /remove filter “/i })).not.toBeInTheDocument();
    });
  });

  it("announces the filtered result summary in a polite live region after 500ms", async () => {
    const { user } = await setup({ search: { placeholder: "Search…" } });
    await user.type(screen.getByRole("textbox", { name: /search…/i }), "laptop");

    await waitFor(
      () => {
        const region = screen.getByRole("status");
        expect(region.getAttribute("aria-live")).toBe("polite");
        expect(region.textContent).toMatch(/^Showing 1 to 1 of 1 results, page 1 of 1$/);
      },
      { timeout: 1500 },
    );
  });

  it("reports multi-row selection to the bulk action callback and the floating ActionBar", async () => {
    const { user } = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Select row AD-1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row AD-3" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.getByTestId("bulk-fire").textContent).toBe("2");

    await user.click(screen.getByRole("button", { name: /clear selection/i }));
    await waitFor(() => {
      expect(screen.queryByText("2 selected")).not.toBeInTheDocument();
    });
  });

  it("navigates rows with ↑/↓, activates with Enter, and toggles selection with Space", async () => {
    const { user, activateSpy } = await setup();

    const rows = bodyRows();
    const first = rows[0] as HTMLElement;
    const second = rows[1] as HTMLElement;
    first.focus();
    expect(document.activeElement).toBe(first);

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(first);

    await user.keyboard("{Enter}");
    expect(activateSpy).toHaveBeenCalledWith("AD-1");

    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => {
      expect(screen.getByRole("checkbox", { name: "Select row AD-2" })).toBeChecked();
    });
  });
});
