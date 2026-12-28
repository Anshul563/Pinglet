import env from "../configs/env";
import { sendBrevoEmail } from "../lib/brevo";

type SendMailInput = {
  from?: string;
  subject: string;
  data?: Record<string, any>;
  email: string;
  html: string;
};

function parseSender(from?: string): { email: string; name?: string } {
  const value = from?.trim();
  if (value) {
    const match = value.match(/^(.*?)\s*<([^>]+)>$/);
    if (match) {
      const name = match[1]?.trim().replace(/^["']|["']$/g, "");
      const email = match[2]?.trim();
      if (email) {
        return { email, ...(name ? { name } : {}) };
      }
    } else if (!value.includes("<")) {
      return { email: value, name: env.EMAIL_FROM_NAME };
    }
  }
  return { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME };
}

export async function sendEmail({ from, email, subject, html }: SendMailInput) {
  return sendBrevoEmail({
    apiKey: env.BREVO_API_KEY,
    sender: parseSender(from),
    to: [{ email }],
    subject,
    htmlContent: html
  });
}
