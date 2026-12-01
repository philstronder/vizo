import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { ApiError, forgotPassword } from "@/lib/api";
import { renderWithProviders } from "../render";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  forgotPassword: vi.fn(),
}));

const resetPassword = vi.fn();
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ resetPassword }) }));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    vi.mocked(forgotPassword).mockResolvedValue();
  });

  it("asks for a link in the page's language and says where it went", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ForgotPasswordForm />);
    await user.type(screen.getByPlaceholderText("you@example.com"), "ana@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(forgotPassword).toHaveBeenCalledWith("ana@example.com", "en-US");
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/ana@example\.com/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Use another email" }));
    expect(screen.getByRole("button", { name: "Send reset link" })).toBeInTheDocument();
  });

  it("shows an error when the request fails", async () => {
    vi.mocked(forgotPassword).mockRejectedValue(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    renderWithProviders(<ForgotPasswordForm />);
    await user.type(screen.getByPlaceholderText("you@example.com"), "ana@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Unable to send the link")).toBeInTheDocument();
  });
});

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

  it("offers a new link when this one is invalid or expired", async () => {
    resetPassword.mockRejectedValue(new ApiError("expired", 400, "reset_link_invalid"));
    renderWithProviders(<ResetPasswordForm token="stale" />);
    await fill("newpass1", "newpass1");
    expect(await screen.findByText("This link is invalid or has expired. Ask for a new one.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toHaveAttribute("href", "/forgot-password");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("offers a new link when opened without a token", () => {
    renderWithProviders(<ResetPasswordForm />);
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toBeInTheDocument();
  });
});
