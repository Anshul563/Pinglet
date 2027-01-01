import { sendBrevoEmail, type BrevoEmailConfig } from "../lib/brevo";

export type AuthOtpPurpose = "signup" | "password_reset";

export type AuthOtpEmailInput = {
  config: BrevoEmailConfig;
  recipientEmail: string;
  recipientName?: string | null;
  code: string;
  purpose: AuthOtpPurpose;
  expiresInMinutes: number;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function firstName(name?: string | null): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed.split(/\s+/)[0]! : "";
}

export function buildAuthOtpEmail(input: AuthOtpEmailInput): {
  subject: string;
  htmlContent: string;
  textContent: string;
  tags: string[];
  headers: Record<string, string>;
} {
  const isSignup = input.purpose === "signup";
  const subject = isSignup
    ? "Your Pinglet verification code"
    : "Reset your Pinglet password";
  const heading = isSignup ? "Verify your email" : "Reset your password";
  const intro = isSignup
    ? "Welcome to Pinglet! Enter this code to confirm your email address and finish creating your account."
    : "We received a request to reset your Pinglet password. Enter this code in the app to choose a new password.";
  const recipient = firstName(input.recipientName);
  const greeting = recipient ? `Hi ${escapeHtml(recipient)},` : "Hi there,";
  const safeCode = escapeHtml(input.code);
  const expiry = `${input.expiresInMinutes} minutes`;
  const footer = isSignup
    ? "If you didn't create a Pinglet account, you can safely ignore this email."
    : "If you didn't request a password reset, you can safely ignore this email. Your password won't change.";

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F6F2FC;font-family:'Outfit',Arial,Helvetica,sans-serif;color:#1B1030;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F6F2FC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding:0 8px 18px 8px;">
                <span style="display:inline-block;width:36px;height:36px;line-height:36px;text-align:center;border-radius:12px;background-color:#A828F5;color:#FFFFFF;font-size:18px;font-weight:700;vertical-align:middle;">P</span>
                <span style="display:inline-block;margin-left:10px;font-size:20px;font-weight:700;letter-spacing:-0.3px;color:#1B1030;vertical-align:middle;">Pinglet</span>
              </td>
            </tr>
            <tr>
              <td style="background-color:#FFFFFF;border:1px solid #ECE5F5;border-radius:24px;padding:30px 28px;box-shadow:0 18px 40px rgba(27,16,48,0.08);">
                <p style="margin:0 0 12px 0;font-size:11px;line-height:16px;letter-spacing:1.4px;text-transform:uppercase;color:#A828F5;font-weight:700;">${escapeHtml(isSignup ? "Account verification" : "Password reset")}</p>
                <h1 style="margin:0 0 16px 0;font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.5px;color:#1B1030;">${escapeHtml(heading)}</h1>
                <p style="margin:0 0 12px 0;font-size:15px;line-height:23px;color:#5B526B;">${greeting}</p>
                <p style="margin:0 0 22px 0;font-size:15px;line-height:23px;color:#5B526B;">${escapeHtml(intro)}</p>
                <div style="margin:0 0 22px 0;padding:18px 16px;border-radius:16px;background-color:#F6F2FC;border:1px solid #ECE5F5;text-align:center;">
                  <div style="margin:0 0 6px 0;font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;color:#7A708C;font-weight:600;">Your code</div>
                  <div style="font-family:'Courier New',Courier,monospace;font-size:34px;line-height:42px;font-weight:700;letter-spacing:8px;color:#1B1030;">${safeCode}</div>
                </div>
                <p style="margin:0;font-size:14px;line-height:21px;color:#5B526B;">This code expires in <strong>${escapeHtml(expiry)}</strong>. Never share it with anyone.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 12px 0 12px;font-size:12px;line-height:18px;color:#7A708C;text-align:center;">${escapeHtml(footer)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textContent = `${greeting}\n\n${heading}\n\n${intro}\n\nYour code: ${input.code}\n\nThis code expires in ${expiry}. Never share it with anyone.\n\n${footer}`;

  return {
    subject,
    htmlContent,
    textContent,
    tags: [
      "pinglet-auth",
      isSignup ? "otp-signup" : "otp-password-reset"
    ],
    headers: {
      "X-Mailin-custom": `otp_purpose:${input.purpose}`
    }
  };
}

export async function sendAuthOtpEmail(
  input: AuthOtpEmailInput
): Promise<{ messageId?: string }> {
  const built = buildAuthOtpEmail(input);
  return sendBrevoEmail({
    apiKey: input.config.apiKey,
    sender: input.config.sender,
    to: [
      {
        email: input.recipientEmail,
        ...(input.recipientName?.trim()
          ? { name: input.recipientName.trim() }
          : {})
      }
    ],
    subject: built.subject,
    htmlContent: built.htmlContent,
    textContent: built.textContent,
    tags: built.tags,
    headers: built.headers
  });
}
