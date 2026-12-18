/**
 * MCP Connect card tests: the user settings surface must advertise the
 * `/api/mcp` endpoint and the stdio CLI, and the admin variant must be
 * wired into the ops settings. Rendered at `/api/mcp`-agnostic level —
 * the origin fills in client-side, so the literal placeholder is
 * asserted in the SSR-safe initial state.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    apiKey: {
      list: vi.fn(async () => ({ data: { apiKeys: [] }, error: null })),
      create: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

import { McpConnectCard } from "@/components/account/mcp-connect-card";
import { AdminMcpConnectCard } from "@/components/admin/mcp-connect-card";

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("MCP connection cards", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders the MCP endpoint copy row and stdio command for users", () => {
    renderWithProviders(<McpConnectCard />);
    expect(screen.getByText("Connect AI Agents (MCP)")).toBeInTheDocument();
    expect(screen.getByText(/\/api\/mcp/)).toBeInTheDocument();
    expect(screen.getByText(/mcp:stdio/)).toBeInTheDocument();
    expect(screen.getByText(/opentrove-mcp/)).toBeInTheDocument();
    const copyButtons = screen.getAllByRole("button", { name: "Copy" });
    expect(copyButtons.length).toBeGreaterThanOrEqual(2);
  });

  it("renders the ops variant for admin settings", () => {
    renderWithProviders(<AdminMcpConnectCard />);
    expect(screen.getByText("Ops via MCP")).toBeInTheDocument();
    expect(screen.getByText(/moderation queue/i)).toBeInTheDocument();
    expect(screen.getByText(/audited/i)).toBeInTheDocument();
  });
});
