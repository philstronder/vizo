import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { Header } from "@/components/layout/Header";
import { fetchNotifications, type AuthUser } from "@/lib/api";
import { renderWithProviders } from "../render";

const push = vi.fn();
let pathname = "/";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchNotifications: vi.fn(),
}));

let user: AuthUser | null = null;
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user, logout: vi.fn() }),
}));

const resident = (overrides: Partial<AuthUser> = {}): AuthUser => ({
  id: "u1",
  name: "Ana Souza",
  email: "ana@example.com",
  buildingName: "Aurora",
  verified: true,
  verificationStatus: "approved",
  memberSince: "2026-01-01T00:00:00.000Z",
  isAdmin: false,
  ...overrides,
});

// jsdom can't follow links; stop it trying (and logging) when one is clicked.
function preventNavigation(e: MouseEvent) {
  if ((e.target as HTMLElement).closest("a")) e.preventDefault();
}

beforeEach(() => {
  document.addEventListener("click", preventNavigation);
  onTestFinished(() => document.removeEventListener("click", preventNavigation));
  pathname = "/";
  user = null;
  sessionStorage.clear();
  vi.mocked(fetchNotifications).mockResolvedValue([]);
});

const search = () => screen.queryByPlaceholderText("Search listings...");
const adminButton = () => screen.queryByRole("button", { name: "Admin" });

describe("Header search", () => {
  it("is hidden until signed in", () => {
    renderWithProviders(<Header />);
    expect(search()).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign In" })).toBeInTheDocument();
  });

  it("is hidden for TV store viewers, who have no building", () => {
    user = resident({ buildingName: undefined });
    renderWithProviders(<Header />);
    expect(search()).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New listing" })).not.toBeInTheDocument();
  });

  it("searches the building's listings once signed in to one", async () => {
    user = resident();
    renderWithProviders(<Header />);
    await userEvent.type(search()!, "sofa bed{Enter}");
    expect(push).toHaveBeenCalledWith("/?q=sofa%20bed");
  });
});

describe("Header admin menu", () => {
  it("is not shown to residents; building admins get a Verifications link instead", () => {
    user = resident({ buildingAdminOf: [{ id: "c1", name: "Aurora" }] });
    renderWithProviders(<Header />);
    expect(adminButton()).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Verifications" })).toHaveAttribute("href", "/verifications");
  });

  it("groups the admin pages in a dropdown", async () => {
    user = resident({ isAdmin: true });
    renderWithProviders(<Header />);

    const toggle = adminButton()!;
    expect(toggle).toHaveAttribute("aria-haspopup", "menu");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(items.map((i) => [i.textContent?.trim(), i.getAttribute("href")])).toEqual([
      ["Verifications", "/verifications"],
      ["Stores", "/stores"],
      ["Condominiums", "/condominiums"],
      ["Admins", "/admins"],
    ]);

    await userEvent.click(toggle);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on Escape, on a click outside and after choosing an item", async () => {
    user = resident({ isAdmin: true });
    renderWithProviders(<Header />);

    await userEvent.click(adminButton()!);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(adminButton()!);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(adminButton()!);
    // A click inside the menu doesn't count as outside.
    fireEvent.pointerDown(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: "Stores" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("highlights the toggle and the current page's item on an admin page", async () => {
    pathname = "/condominiums/c1";
    user = resident({ isAdmin: true });
    renderWithProviders(<Header />);

    expect(adminButton()).toHaveClass("bg-cream-100");
    await userEvent.click(adminButton()!);
    expect(screen.getByRole("menuitem", { name: "Condominiums" })).toHaveClass("font-semibold");
    expect(screen.getByRole("menuitem", { name: "Stores" })).not.toHaveClass("font-semibold");
  });

  it("doesn't highlight the toggle elsewhere", () => {
    pathname = "/orders";
    user = resident({ isAdmin: true });
    renderWithProviders(<Header />);
    expect(adminButton()).not.toHaveClass("bg-cream-100");
  });
});

describe("Header hamburger menu", () => {
  it("offers a new listing and the admin pages", async () => {
    user = resident({ isAdmin: true });
    renderWithProviders(<Header />);
    await userEvent.click(screen.getByRole("button", { name: "Toggle menu" }));

    for (const name of ["Verifications", "Stores", "Condominiums", "Admins"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    // One in the header bar (shown on wider screens), one in the menu.
    expect(screen.getAllByRole("link", { name: "New listing" })).toHaveLength(2);
  });

  it("closes once one of its items is chosen", async () => {
    user = resident();
    renderWithProviders(<Header />);
    await userEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    const [, menuItem] = screen.getAllByRole("link", { name: "New listing" });

    await userEvent.click(menuItem);
    expect(screen.getAllByRole("link", { name: "New listing" })).toHaveLength(1);
  });

  it("stays open when clicking the menu's background", async () => {
    user = resident();
    renderWithProviders(<Header />);
    await userEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    const menuItem = screen.getAllByRole("link", { name: "New listing" })[1];

    await userEvent.click(menuItem.parentElement!);
    expect(screen.getAllByRole("link", { name: "New listing" })).toHaveLength(2);
  });
});
