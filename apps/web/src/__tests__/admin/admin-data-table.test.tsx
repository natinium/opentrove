/**
 * AdminDataTable suite: sorting, client search filtering, column
 * visibility picker, density switch, and multi-row bulk action callback.
 */

import type { ColumnDef } from "@tanstack/react-table";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminDataTable, type AdminDataTableProps } from "@/components/admin/admin-data-table";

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

function columns(): ColumnDef<Row>[] {
  return [
    { accessorKey: "id", header: "ID" },
    {
      accessorKey: "title",
      header: "Title",
      cell: ({ row }) => <span>{row.original.title}</span>,
    },
    { accessorKey: "risk", header: "Risk" },
    { accessorKey: "hiddenCol", header: "Secret", enableHiding: true },
  ] as ColumnDef<Row>[];
}

async function setup(overrides?: Partial<AdminDataTableProps<Row, unknown>>) {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const bulkSpy = vi.fn();
  const props: AdminDataTableProps<Row, unknown> = {
    columns: columns(),
    data: fixture,
    getRowId: (row: Row) => row.id,
    bulkActions: (ids: string[], clear: () => void) => (
      <button type="button" onClick={() => clear()} data-testid="bulk-fire">
        {ids.length}
      </button>
    ),
    onSelectionChange: bulkSpy,
    ariaLabel: "Test table",
    ...overrides,
  };
  render(<AdminDataTable {...props} />);
  return { user, bulkSpy };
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

  it("reports multi-row selection to the bulk action callback", async () => {
    const { user } = await setup();
    await user.click(screen.getByRole("checkbox", { name: "Select row AD-1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row AD-3" }));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.getByTestId("bulk-fire").textContent).toBe("2");

    await user.click(screen.getByRole("button", { name: /clear selection/i }));
    expect(screen.queryByText("2 selected")).not.toBeInTheDocument();
  });
});
