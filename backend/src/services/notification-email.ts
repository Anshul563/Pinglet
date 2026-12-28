import {
  sendBrevoEmail,
  type BrevoEmailConfig,
  type BrevoSendEmailResult
} from "../lib/brevo";

export type NotificationEmailInput = {
  notificationId: string;
  type: string;
  title: string;
  body?: string | null;
  targetConversationId?: string | null;
  recipientEmail: string;
  recipientName?: string | null;
  config: BrevoEmailConfig;
};

export type BuiltNotificationEmail = {
  subject: string;
  htmlContent: string;
  textContent: string;
  tags: string[];
  headers: Record<string, string>;
  actionUrl: string;
  actionLabel: string;
};

const TYPE_LABELS: Record<string, string> = {
  mention: "New mention",
  message: "New message",
  reaction: "New reaction",
  follow: "Friend activity",
  system: "Pinglet update",
  reminder: "Reminder",
  invite: "Invitation"
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeSubject(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, 180) || "Pinglet notification";
}

function firstName(name?: string | null): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed.split(/\s+/)[0]! : "";
}

function bodyToHtml(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

function actionFor(
  type: string,
  targetConversationId?: string | null
): { url: string; label: string } {
  if (
    targetConversationId &&
    ["message", "mention", "reaction"].includes(type)
  ) {
    return {
      url: `pinglet://chat/${encodeURIComponent(targetConversationId)}`,
      label: "Open chat"
    };
  }

  if (type === "follow") {
    return { url: "pinglet://notifications", label: "View friend request" };
  }

  return { url: "pinglet://notifications", label: "Open Pinglet" };
}

/**
 * Build a branded HTML + plain-text notification email. Notification titles
 * and bodies can contain user-generated text, so every dynamic value is
 * escaped before being inserted into the HTML template.
 */
export function buildNotificationEmail(
  input: NotificationEmailInput
): BuiltNotificationEmail {
  const subject = normalizeSubject(input.title);
  const safeSubject = escapeHtml(subject);
  const safeBody = input.body ? bodyToHtml(input.body) : "";
  const recipient = firstName(input.recipientName);
  const greeting = recipient ? `Hi ${escapeHtml(recipient)},` : "Hi there,";
  const typeLabel = TYPE_LABELS[input.type] ?? "Pinglet notification";
  const action = actionFor(input.type, input.targetConversationId);

  const footer =
    "You're receiving this email because email notifications are enabled for your Pinglet account. You can update this anytime in Settings → Notifications.";
  const safeFooter = escapeHtml(footer);

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeSubject}</title>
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
                <p style="margin:0 0 12px 0;font-size:11px;line-height:16px;letter-spacing:1.4px;text-transform:uppercase;color:#A828F5;font-weight:700;">${escapeHtml(typeLabel)}</p>
                <h1 style="margin:0 0 16px 0;font-size:26px;line-height:32px;font-weight:700;letter-spacing:-0.5px;color:#1B1030;">${safeSubject}</h1>
                <p style="margin:0 0 12px 0;font-size:15px;line-height:23px;color:#5B526B;">${greeting}</p>
                ${
                  safeBody
                    ? `<p style="margin:0 0 24px 0;font-size:15px;line-height:23px;color:#5B526B;">${safeBody}</p>`
                    : ""
                }
                <a href="${escapeHtml(action.url)}" style="display:inline-block;padding:13px 22px;border-radius:14px;background-color:#A828F5;color:#FFFFFF;font-size:15px;line-height:20px;font-weight:600;text-decoration:none;">${escapeHtml(action.label)}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 12px 0 12px;font-size:12px;line-height:18px;color:#7A708C;text-align:center;">${safeFooter}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textContent = `${greeting}\n\n${subject}${
    input.body ? `\n\n${input.body}` : ""
  }\n\n${action.label}: ${action.url}\n\n${footer}`;

  return {
    subject,
    htmlContent,
    textContent,
    tags: ["pinglet-notification", `type-${input.type}`],
    headers: {
      "X-Mailin-custom": `notification_id:${input.notificationId}|notification_type:${input.type}`
    },
    actionUrl: action.url,
    actionLabel: action.label
  };
}

export async function sendNotificationEmail(
  input: NotificationEmailInput
): Promise<{ messageId?: string; subject: string }> {
  const built = buildNotificationEmail(input);
  const response: BrevoSendEmailResult = await sendBrevoEmail({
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

  return {
    ...(response.messageId ? { messageId: response.messageId } : {}),
    subject: built.subject
  };
}
