import { env } from "../lib/env";
import { pool } from "./pool";
import { findUserByEmail } from "./users";
import { RESET_TOKEN_TTL_HOURS, createPasswordResetToken } from "./password-resets";

// Prints a single-use link for someone who forgot their password. Send it to
// them yourself (we don't send email yet); on it they choose a new password and
// are signed in. A newer link voids the older ones.
//   npm run user:reset-link -- someone@example.com
async function main() {
  const email = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!email) {
    console.error("Usage: npm run user:reset-link -- <email>");
    process.exit(1);
  }
  const user = await findUserByEmail(email);
  if (!user) {
    console.error(`No user with email ${email}`);
    process.exitCode = 1;
  } else {
    const token = await createPasswordResetToken(user.id);
    console.log(`Password reset link for ${user.email}, valid once for ${RESET_TOKEN_TTL_HOURS} hours:\n`);
    console.log(`${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
