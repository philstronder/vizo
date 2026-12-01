import { createHash, randomBytes } from "node:crypto";
import { pool } from "./pool";
import type { UserRow } from "./users";

// How long a reset link works. Links are handed over by an admin (see
// reset-link.ts) rather than emailed, so they get a day instead of an hour.
export const RESET_TOKEN_TTL_HOURS = 24;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// A new single-use token for the user, voiding any earlier ones. Only its
// SHA-256 is stored.
export async function createPasswordResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
      [userId]
    );
    await client.query(
      `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, now() + make_interval(hours => $3))`,
      [hashToken(token), userId, RESET_TOKEN_TTL_HOURS]
    );
    await client.query("COMMIT");
    return token;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// Sets the new password if the token is valid, unused and unexpired, and
// voids every other outstanding token of that user. Null otherwise.
export async function resetPasswordWithToken(token: string, passwordHash: string): Promise<UserRow | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: used } = await client.query<{ user_id: string }>(
      `UPDATE password_reset_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [hashToken(token)]
    );
    if (!used[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    const userId = used[0].user_id;
    await client.query(
      "UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
      [userId]
    );
    const { rows } = await client.query<UserRow>(
      "UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING *",
      [userId, passwordHash]
    );
    await client.query("COMMIT");
    return rows[0] ?? null;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
