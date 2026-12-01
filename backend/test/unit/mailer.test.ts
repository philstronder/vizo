import { afterEach, describe, expect, it, vi } from "vitest";

// The transport is chosen when lib/mailer loads, so each test loads it afresh.
const sendMailMock = vi.fn();
vi.mock("nodemailer", () => ({ default: { createTransport: vi.fn(() => ({ sendMail: sendMailMock })) } }));

const mail = { to: "ana@example.com", subject: "Hello", text: "Body" };

async function loadMailer() {
  vi.resetModules();
  return import("../../src/lib/mailer");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sendMail", () => {
  it("sends through SMTP_URL from MAIL_FROM", async () => {
    vi.stubEnv("SMTP_URL", "smtp://localhost:2525");
    vi.stubEnv("MAIL_FROM", "VIZO <no-reply@vizo.test>");
    sendMailMock.mockResolvedValue({});
    const { sendMail } = await loadMailer();
    await sendMail(mail);
    expect(sendMailMock).toHaveBeenCalledWith({ from: "VIZO <no-reply@vizo.test>", ...mail });
  });

  it("prints the email instead when SMTP isn't configured", async () => {
    vi.stubEnv("SMTP_URL", "");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { sendMail } = await loadMailer();
    await sendMail(mail);
    expect(log.mock.calls[0][0]).toContain("Body");
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it("only warns in production when SMTP isn't configured, keeping links out of the logs", async () => {
    vi.stubEnv("SMTP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendMail } = await loadMailer();
    await sendMail(mail);
    expect(log).not.toHaveBeenCalled();
    expect(warn.mock.calls[0][0]).not.toContain("Body");
  });
});
