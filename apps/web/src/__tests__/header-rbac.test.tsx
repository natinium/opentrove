/**
 * Header RBAC test: the Admin Ops (/admin) link must NOT render for a
 * standard user and MUST render inside the avatar dropdown for staff.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AvatarMenuUser, UserAvatarMenu } from "@/components/layout/user-avatar-menu";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function fixtureUser(role: string): AvatarMenuUser {
  return {
    id: "usr-1",
    name: "Elena Vance",
    email: "elena.vance@opentrove.dev",
    role,
    avatarBg: "bg-[#4F46E5]",
    handle: "elena",
  };
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /open account menu/i }));
}

describe("header RBAC (admin link visibility)", () => {
  afterEach(cleanup);

  it("does not render the admin link for a standard user", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<UserAvatarMenu user={fixtureUser("user")} />);
    await openMenu(user);

    expect(screen.queryByRole("link", { name: /admin ops/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /my profile & ads/i })).toBeInTheDocument();
  });

  it("renders the admin link inside the dropdown for an admin", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<UserAvatarMenu user={fixtureUser("admin")} />);
    await openMenu(user);

    const adminLink = screen.getByRole("link", { name: /admin ops/i });
    expect(adminLink).toBeInTheDocument();
    expect(adminLink).toHaveAttribute("href", "/admin");
  });

  it("renders the admin link for moderators too", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<UserAvatarMenu user={fixtureUser("moderator")} />);
    await openMenu(user);
    expect(screen.getByRole("link", { name: /admin ops/i })).toBeInTheDocument();
  });
});
