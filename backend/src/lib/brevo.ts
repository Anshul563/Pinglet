export type BrevoAddress = {
  email: string;
  name?: string;
};

export type BrevoSendEmailInput = {
  apiKey: string;
  sender: BrevoAddress;
  to: BrevoAddress[];
  subject: string;
  htmlContent?: string;
  textContent?: string;
  replyTo?: BrevoAddress;
  tags?: string[];
  headers?: Record<string, string>;
  templateId?: number;
  params?: Record<string, unknown>;
};

export type BrevoSendEmailResult = {
  messageId?: string;
  messageIds?: string[];
};

export type BrevoEmailConfig = {
  apiKey: string;
  sender: {
    email: string;
    name: string;
  };
};

export type BrevoEnv = {
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  EMAIL_FROM?: string;
};

const BREVO_TRANSACTIONAL_EMAIL_URL = "https://api.brevo.com/v3/smtp/email";

export class BrevoApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "BrevoApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Resolve the Brevo transactional email configuration from Worker bindings.
 * The sender address must be a verified sender/domain in the Brevo account.
 */
export function getBrevoEmailConfig(env: BrevoEnv): BrevoEmailConfig {
  const apiKey = env.BREVO_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is not configured");
  }

  const senderEmail = (env.BREVO_SENDER_EMAIL ?? env.EMAIL_FROM ?? "").trim();
  if (!senderEmail) {
    throw new Error("BREVO_SENDER_EMAIL is not configured");
  }

  return {
    apiKey,
    sender: {
      email: senderEmail,
      name: env.BREVO_SENDER_NAME?.trim() || "Pinglet"
    }
  };
}

/**
 * Send a transactional email through the Brevo v3 REST API.
 *
 * Cloudflare Workers do not need the Brevo SDK for a single HTTP endpoint;
 * calling the API directly keeps the Worker bundle small and works with the
 * runtime's native fetch implementation.
 */
export async function sendBrevoEmail(
  input: BrevoSendEmailInput
): Promise<BrevoSendEmailResult> {
  const apiKey = input.apiKey?.trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is not configured");
  }
  if (!input.sender?.email) {
    throw new Error("A Brevo sender email address is required");
  }
  if (!input.to?.length) {
    throw new Error("At least one Brevo recipient is required");
  }
  if (!input.templateId && !input.htmlContent && !input.textContent) {
    throw new Error("Brevo email content is required");
  }

  const body: Record<string, unknown> = {
    sender: {
      email: input.sender.email,
      ...(input.sender.name ? { name: input.sender.name } : {})
    },
    to: input.to.map((recipient) => ({
      email: recipient.email,
      ...(recipient.name ? { name: recipient.name } : {})
    })),
    subject: input.subject
  };

  if (input.htmlContent !== undefined) body.htmlContent = input.htmlContent;
  if (input.textContent !== undefined) body.textContent = input.textContent;
  if (input.replyTo?.email) {
    body.replyTo = {
      email: input.replyTo.email,
      ...(input.replyTo.name ? { name: input.replyTo.name } : {})
    };
  }
  if (input.tags?.length) body.tags = input.tags;
  if (input.headers && Object.keys(input.headers).length) {
    body.headers = input.headers;
  }
  if (input.templateId !== undefined) body.templateId = input.templateId;
  if (input.params && Object.keys(input.params).length) {
    body.params = input.params;
  }

  const response = await fetch(BREVO_TRANSACTIONAL_EMAIL_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey
    },
    body: JSON.stringify(body)
  });

  const raw = await response.text();
  let payload: Record<string, unknown> | null = null;
  if (raw) {
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      // Non-JSON error bodies are still surfaced below.
    }
  }

  if (!response.ok) {
    const message =
      (typeof payload?.message === "string" && payload.message) ||
      raw ||
      `Brevo email request failed (${response.status})`;
    const code = typeof payload?.code === "string" ? payload.code : undefined;
    throw new BrevoApiError(message, response.status, code);
  }

  const result: BrevoSendEmailResult = {};
  if (typeof payload?.messageId === "string") {
    result.messageId = payload.messageId;
  }
  if (Array.isArray(payload?.messageIds)) {
    result.messageIds = payload.messageIds.filter(
      (id): id is string => typeof id === "string"
    );
  }
  return result;
}
