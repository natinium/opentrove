/**
 * CategorySchemaBuilder suite: adding and removing fields must emit a
 * valid `CategoryAttributeDef[]` that compiles under the core Zod v4
 * attribute validator (`buildCategoryAttributeSchema`), exactly the way
 * `/post` will consume it.
 */

import { buildCategoryAttributeSchema } from "@opentrove/core";
import type { CategoryAttributeDef } from "@opentrove/db";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { CategorySchemaBuilder } from "@/components/admin/category-schema-builder";

const user = userEvent.setup({ pointerEventsCheck: 0 });

/** Feeds the emitted value straight back so inputs stay controlled. */
function Harness({ initial }: Readonly<{ initial: CategoryAttributeDef[] }>) {
  const [defs, setDefs] = useState<CategoryAttributeDef[]>(initial);
  return (
    <div>
      <CategorySchemaBuilder value={defs} onChange={setDefs} />
      <pre data-testid="emitted">{JSON.stringify(defs)}</pre>
    </div>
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
});
