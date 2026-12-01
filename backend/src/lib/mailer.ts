import nodemailer from "nodemailer";
import { env } from "./env";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

const transport = env.smtpUrl ? nodemailer.createTransport(env.smtpUrl) : null;

// Sends through SMTP_URL. Without it (local development) the email is printed
// to the console instead, so links such as password resets can still be followed.
export async function sendMail(mail: Mail): Promise<void> {
  if (!transport) {
    if (!env.isProduction) console.log(`[mail] To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
    else console.warn(`[mail] SMTP_URL is not set; not sending "${mail.subject}"`);
    return;
  }
  await transport.sendMail({ from: env.mailFrom, ...mail });
}
