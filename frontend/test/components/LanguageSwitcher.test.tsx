import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AuthShell } from "@/components/auth/AuthShell";
import { renderWithProviders } from "../render";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  document.cookie = "vizo_locale=; max-age=0; path=/";
  document.documentElement.lang = "";
  sessionStorage.clear();
});

describe("LanguageSwitcher", () => {
  it("shows every language by name, with the current one checked", () => {
    renderWithProviders(<LanguageSwitcher />, { locale: "pt-BR" });

    const group = screen.getByRole("radiogroup", { name: "Idioma" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Português" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "English" })).not.toBeChecked();
    // Each label is tagged with its own language for screen readers.
    expect(screen.getByRole("radio", { name: "English" })).toHaveAttribute("lang", "en-US");
  });

  it("switches language, remembering the choice in a cookie", async () => {
    renderWithProviders(<LanguageSwitcher />);

    await userEvent.click(screen.getByRole("radio", { name: "Português" }));

    expect(screen.getByRole("radiogroup", { name: "Idioma" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Português" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "English" })).not.toBeChecked();
    expect(document.documentElement.lang).toBe("pt-BR");
    expect(document.cookie).toContain("vizo_locale=pt-BR");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does nothing when the current language is chosen again", async () => {
    renderWithProviders(<LanguageSwitcher />);
    await userEvent.click(screen.getByRole("radio", { name: "English" }));
    expect(refresh).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("vizo_locale");
  });
});

describe("AuthShell", () => {
  it("lets visitors pick a language before signing in", async () => {
    renderWithProviders(
      <AuthShell title="Welcome back" subtitle="Sign in" footer="No account?">
        <form />
      </AuthShell>,
    );
    await userEvent.click(screen.getByRole("radio", { name: "Português" }));
    expect(document.documentElement.lang).toBe("pt-BR");
  });
});
