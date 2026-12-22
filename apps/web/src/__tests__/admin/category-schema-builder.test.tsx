/**
 * CategorySchemaBuilder suite (9C-6 v2): the TanStack Form `mode="array"`
 * editor must emit a valid `CategoryAttributeDef[]` that compiles under the
 * core Zod v4 attribute validator, reject duplicate keys on submit, and run
 * the attribute-impact guard before removing or renaming a SAVED key.
 */

import { buildCategoryAttributeSchema } from "@opentrove/core";
import type { CategoryAttributeDef } from "@opentrove/db";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategorySchemaBuilder,
  type SchemaBuilderHandle,
} from "@/components/admin/category-schema-builder";
import { api } from "@/lib/api-client";

const user = userEvent.setup({ pointerEventsCheck: 0 });

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

/** Feeds the emitted value straight back so inputs stay controlled. */
function Harness({
  initial,
  savedSchema = [],
  categoryId = null,
}: Readonly<{
  initial: CategoryAttributeDef[];
  savedSchema?: CategoryAttributeDef[];
  categoryId?: string | null;
}>) {
  const [defs, setDefs] = useState<CategoryAttributeDef[]>(initial);
  const [submitted, setSubmitted] = useState<CategoryAttributeDef[] | "invalid" | null>(null);
  const handle: { current: SchemaBuilderHandle | null } = { current: null };
  return (
    <QueryClientProvider client={makeClient()}>
      <div>
        <CategorySchemaBuilder
          value={defs}
          onChange={setDefs}
          savedSchema={savedSchema}
          categoryId={categoryId}
          ref={(h) => {
            handle.current = h;
          }}
        />
        <pre data-testid="emitted">{JSON.stringify(defs)}</pre>
        <button
          type="button"
          onClick={async () => {
            const result = (await handle.current?.submit()) ?? "invalid";
            setSubmitted(result);
          }}
        >
          run submit
        </button>
        <pre data-testid="submitted">{JSON.stringify(submitted)}</pre>
      </div>
    </QueryClientProvider>
  );
}

function emitted(): CategoryAttributeDef[] {
  return JSON.parse(screen.getByTestId("emitted").textContent ?? "[]") as CategoryAttributeDef[];
}

describe("CategorySchemaBuilder", () => {
  afterEach(cleanup);

  it("emits a field on Add field and removes it again", async () => {
    render(<Harness initial={[]} />);

    await user.click(screen.getByRole("button", { name: /add field/i }));
    let defs = emitted();
    expect(defs).toHaveLength(1);
    expect(defs[0]).toMatchObject({ label: "New Attribute", type: "text" });

    await user.click(screen.getByRole("button", { name: /^remove/i }));
    defs = emitted();
    expect(defs).toHaveLength(0);
  });

  it("emits definitions that compile and validate with the core Zod builder", async () => {
    render(<Harness initial={[]} />);

    // Add two typed fields via the presets.
    await user.click(screen.getByRole("button", { name: /^year$/i }));
    await user.click(screen.getByRole("button", { name: /^transmission$/i }));

    const defs = emitted();
    expect(defs).toEqual([
      { key: "year", label: "Year", type: "number" },
      { key: "transmission", label: "Transmission", type: "select" },
    ]);

    // The emitted array is what /post consumes via core's Zod v4 compiler.
    const schema = buildCategoryAttributeSchema(defs);
    const parsed = schema.safeParse({ year: 2022, transmission: "Manual" });
    expect(parsed.success).toBe(true);
  });

  it("edits a field's label in place", async () => {
    render(<Harness initial={[{ key: "warranty", label: "Under Warranty", type: "boolean" }]} />);

    const labelBox = screen.getByLabelText(/label/i) as HTMLInputElement;
    await user.clear(labelBox);
    await user.type(labelBox, "Warranty OK");

    const defs = emitted();
    expect(defs[0]).toMatchObject({ key: "warranty", label: "Warranty OK", type: "boolean" });
    expect(screen.getByDisplayValue("Warranty OK")).toBeInTheDocument();
  });

  it("validates on submit: duplicates reject, cleaned arrays resolve", async () => {
    render(
      <Harness
        initial={[
          { key: "year", label: "Year", type: "number" },
          { key: "year", label: "Year Two", type: "number" },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "run submit" }));
    await waitFor(
      () => {
        expect(screen.getByTestId("submitted").textContent).toContain("invalid");
      },
      { timeout: 4000 },
    );
    // The duplicate-key row surfaces an inline error.
    expect(screen.getAllByText(/already uses this key/i).length).toBeGreaterThanOrEqual(1);

    // Remove the duplicate row (non-saved key — no guard), submit resolves
    // with the cleaned array.
    await user.click(screen.getAllByRole("button", { name: /^remove/i })[1] as HTMLElement);
    await waitFor(() => {
      expect(emitted()).toHaveLength(1);
    });
    await user.click(screen.getByRole("button", { name: "run submit" }));
    await waitFor(
      () => {
        const submitted = JSON.parse(screen.getByTestId("submitted").textContent ?? "null") as
          | CategoryAttributeDef[]
          | "invalid"
          | null;
        expect(Array.isArray(submitted)).toBe(true);
        expect((submitted as CategoryAttributeDef[])[0]?.key).toBe("year");
      },
      { timeout: 4000 },
    );
  });

  it("guards removal of a SAVED key behind the active-listings impact dialog", async () => {
    const impactSpy = vi.spyOn(api.admin, "categoryImpact").mockResolvedValue({
      categoryId: "c1",
      categorySlug: "electronics",
      key: "year",
      total: 5,
      active: 2,
    });

    const saved: CategoryAttributeDef[] = [{ key: "year", label: "Year", type: "number" }];
    render(<Harness initial={[...saved]} savedSchema={saved} categoryId="c1" />);

    // Removing a saved key opens the guard instead of deleting right away.
    await user.click(screen.getByRole("button", { name: /^remove/i }));
    expect(emitted()).toHaveLength(1); // still present
    await waitFor(() => {
      expect(screen.getByTestId("impact-guard-copy").textContent).toContain("2 active listings");
    });
    expect(impactSpy).toHaveBeenCalledWith("c1", "year");

    await user.click(screen.getByRole("button", { name: /delete anyway/i }));
    await waitFor(() => {
      expect(emitted()).toHaveLength(0);
    });
    impactSpy.mockRestore();
  });

  it("removes non-saved keys immediately (no guard)", async () => {
    const impactSpy = vi.spyOn(api.admin, "categoryImpact");
    render(
      <Harness
        initial={[{ key: "draft_only", label: "Draft Only", type: "text" }]}
        savedSchema={[]}
        categoryId="c1"
      />,
    );
    await user.click(screen.getByRole("button", { name: /^remove/i }));
    expect(emitted()).toHaveLength(0);
    expect(impactSpy).not.toHaveBeenCalled();
    impactSpy.mockRestore();
  });
});
