import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/app";
import { pool } from "../../src/db/pool";
import { sendMail } from "../../src/lib/mailer";

// Forgot password against the real tables: the emailed token, its single use,
// expiry and cooldown. The email itself is captured instead of sent.

vi.mock("../../src/lib/mailer", () => ({ sendMail: vi.fn(async () => {}) }));

const viewer = {
  accountType: "viewer",
  name: "Bruno Lima",
  email: "bruno@example.com",
  password: "oldpass1",
  phone: "11999990000",
  deliveryAddress: {
    postalCode: "01310-100",
    street: "Avenida Paulista",
    number: "1000",
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
  },
};

async function requestLink(email = viewer.email): Promise<string> {
  vi.mocked(sendMail).mockClear();
  const res = await request(app).post("/api/auth/forgot-password").send({ email });
  expect(res.status).toBe(204);
  const text = vi.mocked(sendMail).mock.calls[0][0].text;
  return new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
}

const signIn = (password: string) => request(app).post("/api/auth/login").send({ email: viewer.email, password });

beforeEach(async () => {
  vi.mocked(sendMail).mockClear();
  await request(app).post("/api/auth/register").send(viewer);
});

describe("password reset", () => {
  it("sets a new password from the emailed link and signs the user in", async () => {
    const token = await requestLink();

    const res = await request(app).post("/api/auth/reset-password").send({ token, password: "newpass1" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: viewer.email });
    expect(String(res.headers["set-cookie"])).toMatch(/vizo_token=/);

    expect((await signIn("oldpass1")).status).toBe(401);
    expect((await signIn("newpass1")).status).toBe(200);
  });

  it("stores only a hash of the token", async () => {
    const token = await requestLink();
    const { rows } = await pool.query<{ token_hash: string }>("SELECT token_hash FROM password_reset_tokens");
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toBe(token);
  });

  it("works only once", async () => {
    const token = await requestLink();
    await request(app).post("/api/auth/reset-password").send({ token, password: "newpass1" });
    const again = await request(app).post("/api/auth/reset-password").send({ token, password: "newpass2" });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe("reset_link_invalid");
    expect((await signIn("newpass1")).status).toBe(200);
  });

  it("expires", async () => {
    const token = await requestLink();
    await pool.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 second'");
    const res = await request(app).post("/api/auth/reset-password").send({ token, password: "newpass1" });
    expect(res.body.code).toBe("reset_link_invalid");
  });

  it("sends at most one email a minute, and a newer link voids the older one", async () => {
    const first = await requestLink();
    vi.mocked(sendMail).mockClear();

    const res = await request(app).post("/api/auth/forgot-password").send({ email: viewer.email });
    expect(res.status).toBe(204);
    expect(sendMail).not.toHaveBeenCalled();

    await pool.query("UPDATE password_reset_tokens SET created_at = now() - interval '2 minutes'");
    const second = await requestLink();

    const stale = await request(app).post("/api/auth/reset-password").send({ token: first, password: "newpass1" });
    expect(stale.body.code).toBe("reset_link_invalid");
    const fresh = await request(app).post("/api/auth/reset-password").send({ token: second, password: "newpass1" });
    expect(fresh.status).toBe(200);
  });

  it("rejects a made-up token", async () => {
    const res = await request(app).post("/api/auth/reset-password").send({ token: "made-up", password: "newpass1" });
    expect(res.body.code).toBe("reset_link_invalid");
  });

  it("answers the same for an unknown email without creating a token", async () => {
    const res = await request(app).post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
    expect(res.status).toBe(204);
    const { rows } = await pool.query("SELECT 1 FROM password_reset_tokens");
    expect(rows).toHaveLength(0);
  });
});
