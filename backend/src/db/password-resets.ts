import { createHash, randomBytes } from "node:crypto";
import { pool } from "./pool";
import type { UserRow } from "./users";

// How long an emailed reset link works.
export const RESET_TOKEN_TTL_MINUTES = 60;
// At most one email per account in this window, so the form can't be used to
// flood someone's inbox.
const RESEND_COOLDOWN_SECONDS = 60;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// A new single-use token for the user, voiding any earlier ones. Null when a
// link was already sent moments ago.
export async function createPasswordResetToken(userId: string): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const { rowCount } = await pool.query(
    `WITH recent AS (
       SELECT 1 FROM password_reset_tokens
       WHERE user_id = $1 AND created_at > now() - make_interval(secs => $4)
     ), voided AS (
       UPDATE password_reset_tokens SET used_at = now()
       WHERE user_id = $1 AND used_at IS NULL AND NOT EXISTS (SELECT 1 FROM recent)
     )
     INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
     SELECT $2, $1, now() + make_interval(mins => $3)
     WHERE NOT EXISTS (SELECT 1 FROM recent)`,
    [userId, hashToken(token), RESET_TOKEN_TTL_MINUTES, RESEND_COOLDOWN_SECONDS]
  );
  return rowCount ? token : null;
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
