/**
 * Admin forms suite (Phase 9B): the TanStack Form v1 + Zod 4 + `<Field>`
 * rejection form asserts `data-invalid` / `aria-invalid="true"` and a
 * `<FieldError role="alert">` on invalid submit, and submits the trimmed
 * reason on valid input (server error mapping stays in the mutations).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RejectReasonForm } from "@/components/admin/moderation-view";

describe("admin forms — TanStack Form v1 + <Field>", () => {
  afterEach(cleanup);

  it("marks the reason field invalid and alerts on an invalid submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <RejectReasonForm
        isPending={false}
        submitLabel="Reject listing"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const input = screen.getByLabelText(/rejection reason/i);
    // Clear the preset down to an invalid (too-short) value.
    await user.clear(input);
    await user.type(input, "no");

    await user.click(screen.getByRole("button", { name: /reject listing/i }));

    await waitFor(() => {
      const field = input.closest("[data-slot='field']");
      expect(field).toHaveAttribute("data-invalid", "true");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("alert")).toHaveTextContent(/min 4 chars/i);
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the trimmed reason when validation passes", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <RejectReasonForm
        isPending={false}
        submitLabel="Reject listing"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    // The preset default is valid; submitting calls back with the preset.
    await user.click(screen.getByRole("button", { name: /reject listing/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    const value = onSubmit.mock.calls[0]?.[0] as { rejectReason: string };
    expect(value.rejectReason.length).toBeGreaterThanOrEqual(4);
    expect(value.rejectReason).toBe(value.rejectReason.trim());
  });
});
