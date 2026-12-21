/**
 * Admin RBAC suite: the `(admin)` layout gate (`canAccessAdmin`) plus the
 * 403 screen. Standard users must be denied; admin and moderator pass;
 * banned staff are locked out; and the denied screen never leaks a single
 * admin module, sidebar link, or data row.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminDenied } from "@/components/admin/admin-denied";
import { canAccessAdmin } from "@/lib/admin-access";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function fixtureUser(role: string, banned = false) {
  return { id: "usr-1", name: "Elena", email: "elena@opentrove.dev", role, banned };
}

describe("admin layout RBAC gate (canAccessAdmin)", () => {
  afterEach(cleanup);

  it("denies anonymous visitors", () => {
    expect(canAccessAdmin(null)).toBe(false);
    expect(canAccessAdmin(undefined)).toBe(false);
  });

  it("denies standard users and non-staff roles", () => {
    expect(canAccessAdmin(fixtureUser("user"))).toBe(false);
    expect(canAccessAdmin(fixtureUser("seller"))).toBe(false);
  });

  it("admits admins and moderators", () => {
    expect(canAccessAdmin(fixtureUser("admin"))).toBe(true);
    expect(canAccessAdmin(fixtureUser("moderator"))).toBe(true);
  });

  it("locks out banned staff accounts", () => {
    expect(canAccessAdmin(fixtureUser("admin", true))).toBe(false);
    expect(canAccessAdmin(fixtureUser("moderator", true))).toBe(false);
  });
});

describe("AdminDenied 403 screen", () => {
  afterEach(cleanup);

  it("renders the 403 screen with a path back to the marketplace", () => {
    render(<AdminDenied />);
    expect(screen.getByRole("heading", { name: /403 — access denied/i })).toBeInTheDocument();
    const back = screen.getByRole("link", { name: /back to the marketplace/i });
    expect(back).toHaveAttribute("href", "/explore");
  });

  it("never leaks admin module names or chrome", () => {
    render(<AdminDenied />);
    for (const module_ of [
      "Bento Overview",
      "Live Analytics",
      "Moderation Queue",
      "All Inventory",
      "Abuse Reports",
      "Categories & Schemas",
      "Users & KYC",
      "Billing Ledger",
      "API & Webhooks",
      "Audit Logs",
      "Platform Rules",
    ]) {
      expect(screen.queryByText(module_)).not.toBeInTheDocument();
    }
  });
});
