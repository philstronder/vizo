import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../../src/app";
import { pool } from "../../src/db/pool";
import { findUserByEmail } from "../../src/db/users";
import { createPasswordResetToken } from "../../src/db/password-resets";

// Password reset links against the real tables: the token an admin hands out
// (npm run user:reset-link), its single use and expiry.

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

async function newToken(): Promise<string> {
  const user = await findUserByEmail(viewer.email);
  return createPasswordResetToken(user!.id);
}

const reset = (token: string, password: string) =>
  request(app).post("/api/auth/reset-password").send({ token, password });
const signIn = (password: string) => request(app).post("/api/auth/login").send({ email: viewer.email, password });

beforeEach(async () => {
  await request(app).post("/api/auth/register").send(viewer);
});

describe("password reset", () => {
  it("sets a new password from the link and signs the user in", async () => {
    const res = await reset(await newToken(), "newpass1");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: viewer.email });
    expect(String(res.headers["set-cookie"])).toMatch(/vizo_token=/);

    expect((await signIn("oldpass1")).status).toBe(401);
    expect((await signIn("newpass1")).status).toBe(200);
  });

  it("stores only a hash of the token, valid for a day", async () => {
    const token = await newToken();
    const { rows } = await pool.query<{ token_hash: string; hours: number }>(
      "SELECT token_hash, EXTRACT(EPOCH FROM expires_at - created_at) / 3600 AS hours FROM password_reset_tokens"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toBe(token);
    expect(Number(rows[0].hours)).toBeCloseTo(24);
  });

  it("works only once", async () => {
    const token = await newToken();
    await reset(token, "newpass1");
    const again = await reset(token, "newpass2");
    expect(again.status).toBe(400);
    expect(again.body.code).toBe("reset_link_invalid");
    expect((await signIn("newpass1")).status).toBe(200);
  });

  it("expires", async () => {
    const token = await newToken();
    await pool.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 second'");
    expect((await reset(token, "newpass1")).body.code).toBe("reset_link_invalid");
  });

  it("voids an older link when a newer one is made", async () => {
    const first = await newToken();
    const second = await newToken();
    expect((await reset(first, "newpass1")).body.code).toBe("reset_link_invalid");
    expect((await reset(second, "newpass1")).status).toBe(200);
  });

  it("rejects a made-up token", async () => {
    expect((await reset("made-up", "newpass1")).body.code).toBe("reset_link_invalid");
  });
});
