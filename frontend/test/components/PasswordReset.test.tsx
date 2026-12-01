import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { ApiError } from "@/lib/api";
import { renderWithProviders } from "../render";

const resetPassword = vi.fn();
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ resetPassword }) }));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

describe("ResetPasswordForm", () => {
  beforeEach(() => {
    resetPassword.mockResolvedValue(undefined);
  });

  async function fill(password: string, confirmation: string) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("New password"), password);
    await user.type(screen.getByLabelText("Confirm new password"), confirmation);
    await user.click(screen.getByRole("button", { name: "Save new password" }));
  }

  it("saves the new password with the link's token and goes home signed in", async () => {
    renderWithProviders(<ResetPasswordForm token="tok-123" />);
    await fill("newpass1", "newpass1");
    expect(resetPassword).toHaveBeenCalledWith("tok-123", "newpass1");
    expect(push).toHaveBeenCalledWith("/");
  });

  it("checks that both passwords match", async () => {
    renderWithProviders(<ResetPasswordForm token="tok-123" />);
    await fill("newpass1", "newpass2");
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("says to ask for a new link when this one is invalid or expired", async () => {
    resetPassword.mockRejectedValue(new ApiError("expired", 400, "reset_link_invalid"));
    renderWithProviders(<ResetPasswordForm token="stale" />);
    await fill("newpass1", "newpass1");
    expect(await screen.findByText("This link is invalid or has expired. Ask us for a new one.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("says the link is incomplete when opened without a token", () => {
    renderWithProviders(<ResetPasswordForm />);
    expect(screen.getByText(/This link is incomplete/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });
});
