import { Hono, type Context } from "hono";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  notificationPreferencesTable,
  notificationRecipientsTable,
  notificationsTable,
  chatParticipantsTable,
  usersTable,
  usernamesTable,
  deviceTokensTable
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { STATUS_CODES } from "../constants/status-codes";
import {
  NotificationService,
  resolveNotificationPreferences
} from "../services/notifications";
import { sendNotificationEmail } from "../services/notification-email";
import {
  BrevoApiError,
  getBrevoEmailConfig
} from "../lib/brevo";
import { getQStashReceiver, getRedis } from "../lib/upstash";

type ChannelDeliveryResult =
  | { delivered: true; providerMessageId?: string }
  | { delivered: false; reason: string };

export const notificationRoutes = new Hono<AppEnv>();

/* ============================================================================
 * Validation schemas
 * ============================================================================ */

const ListNotificationsSchema = z.object({
  limit: z
    .string()
    .optional()
    .default("50")
    .transform((v) => {
      const n = Number(v);
      return Number.isInteger(n) && n > 0 && n <= 100 ? n : 50;
    }),
  cursor: z.string().optional()
});

const CreateNotificationSchema = z.object({
  type: z.enum([
    "mention",
    "message",
    "reaction",
    "follow",
    "system",
    "reminder",
    "invite"
  ]),
  title: z.string().min(1).max(200),
  body: z.string().max(4000).optional(),
  actorId: z.string().min(1).max(128).optional(),
  targetUserId: z.string().min(1).max(128).optional(),
  targetUserIds: z.array(z.string().min(1).max(128)).max(1000).optional(),
  targetConversationId: z.string().min(1).max(128).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  channels: z
    .array(z.enum(["in_app", "push", "email", "sms"]))
    .default(["in_app"]),
  ttlMs: z.number().int().positive().optional()
});

const MarkReadSchema = z.object({
  notificationId: z.string().min(1).max(128)
});

const UpdatePreferencesSchema = z.object({
  in_app: z.boolean().optional(),
  push: z.boolean().optional(),
  email: z.boolean().optional(),
  sms: z.boolean().optional(),
  mention: z.boolean().optional(),
  message: z.boolean().optional(),
  reaction: z.boolean().optional(),
  follow: z.boolean().optional(),
  system: z.boolean().optional(),
  reminder: z.boolean().optional()
});

const RegisterDeviceSchema = z.object({
  token: z.string().min(1).max(256),
  platform: z.enum(["android", "ios", "web"]).default("android")
});

const QStashDeliverySchema = z.object({
  notificationId: z.string().min(1).max(128),
  userId: z.string().min(1).max(128),
  channel: z.enum(["in_app", "push", "email", "sms"]),
  deliveredAt: z.number().int().optional()
});

/* ============================================================================
 * QStash callback: reliable cross-channel delivery
 *
 * Registered BEFORE the bearer-auth middleware so QStash can call it without a
 * session token. QStash authenticity is instead established by verifying the
 * Upstash-Signature (Ed25519) when QSTASH_PUBLIC_KEY is configured.
 * ============================================================================ */

/**
 * POST /api/notifications/qstash/deliver
 *
 * QStash calls this endpoint to deliver a notification to a single channel for
 * a single recipient. QStash retries on failure until the message expires, so
 * transient email/push outages never lose a notification.
 */
notificationRoutes.post("/qstash/deliver", async (c) => {
  const receiver = getQStashReceiver({
    currentSigningKey: c.env.QSTASH_CURRENT_SIGNING_KEY,
    nextSigningKey: c.env.QSTASH_NEXT_SIGNING_KEY
  });
  const rawBody = await c.req.text();
  const signature = c.req.header("Upstash-Signature") ?? "";

  if (receiver) {
    try {
      await receiver.verify({
        signature,
        body: rawBody,
        // QStash verifies against the URL it published to; build it from our
        // configured public origin plus the path so it works behind a proxy.
        url: new URL(
          "/api/notifications/qstash/deliver",
          c.env.QSTASH_CALLBACK_URL
        ).toString()
      });
    } catch {
      return ApiResponse.unauthorized(c, "Invalid QStash signature");
    }
  }

  const body = JSON.parse(rawBody || "{}");
  const parsed = QStashDeliverySchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid delivery payload",
      parsed.error.issues
    );
  }

  const { notificationId, userId, channel } = parsed.data;
  const db = c.get("db");

  const [recipient] = await db
    .select()
    .from(notificationRecipientsTable)
    .where(
      and(
        eq(notificationRecipientsTable.notification_id, notificationId),
        eq(notificationRecipientsTable.user_id, userId)
      )
    )
    .limit(1);
  if (!recipient) {
    return ApiResponse.notFound(c, "Notification recipient not found");
  }

  const deliveredChannels: string[] = Array.isArray(
    recipient.delivered_channels
  )
    ? recipient.delivered_channels
    : (JSON.parse(String(recipient.delivered_channels ?? "[]")) as string[]);

  if (deliveredChannels.includes(channel)) {
    return ApiResponse.ok(c, "Channel already delivered", {
      notificationId,
      userId,
      channel
    });
  }

  const delivery = await deliverChannel(c, userId, channel, notificationId);
  if (!delivery.delivered) {
    return ApiResponse.ok(c, "Notification delivery skipped", {
      notificationId,
      userId,
      channel,
      delivered: false,
      reason: delivery.reason
    });
  }

  const nextDelivered = Array.from(new Set([...deliveredChannels, channel]));
  await db
    .update(notificationRecipientsTable)
    .set({ delivered_channels: JSON.stringify(nextDelivered) })
    .where(
      and(
        eq(notificationRecipientsTable.notification_id, notificationId),
        eq(notificationRecipientsTable.user_id, userId)
      )
    );

  return ApiResponse.ok(c, "Notification delivered", {
    notificationId,
    userId,
    channel,
    delivered: true,
    ...(delivery.providerMessageId
      ? { providerMessageId: delivery.providerMessageId }
      : {})
  });
});

/* ============================================================================
 * Authenticated user routes
 * ============================================================================ */

notificationRoutes.use("*", requireAuth);

/**
 * GET /api/notifications
 * List my notifications, newest first, keyset-paginated by cursor.
 */
notificationRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const parsed = ListNotificationsSchema.safeParse({
    limit: c.req.query("limit"),
    cursor: c.req.query("cursor")
  });
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid list params",
      parsed.error.issues
    );
  }

  const { limit, cursor } = parsed.data;
  const { items, nextCursor } = await new NotificationService(
    c.get("db"),
    c.env
  ).listNotifications(userId, {
    limit,
    ...(cursor ? { cursor } : {})
  });

  return ApiResponse.ok(c, "Notifications retrieved", { items, nextCursor });
});

/**
 * GET /api/notifications/unseen-count
 * Fast unseen count (Redis counter, D1 fallback).
 */
notificationRoutes.get("/unseen-count", async (c) => {
  const userId = c.get("userId");
  const count = await new NotificationService(
    c.get("db"),
    c.env
  ).getUnseenCount(userId);
  return ApiResponse.ok(c, "Unseen count retrieved", { count });
});

/**
 * POST /api/notifications/devices
 * Register an FCM device token for the current user so push notifications
 * can be delivered to this device.
 */
notificationRoutes.post("/devices", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = RegisterDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid device registration",
      parsed.error.issues
    );
  }

  const { token, platform } = parsed.data;
  const now = Date.now();

  await db
    .insert(deviceTokensTable)
    .values({ token, user_id: userId, platform, created_at: now, updated_at: now })
    .onConflictDoUpdate({
      target: deviceTokensTable.token,
      set: {
        user_id: userId,
        platform,
        updated_at: now
      }
    });

  return ApiResponse.ok(c, "Device registered", { token });
});

/**
 * POST /api/notifications
 * Create a notification. A normal user can only create notifications addressed
 * to themselves unless they are the actor. Target users must exist.
 */
notificationRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = CreateNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid notification",
      parsed.error.issues
    );
  }

  const input = parsed.data;
  const isActor = input.actorId === userId;
  if (
    input.targetUserId &&
    input.targetUserId !== userId &&
    !isActor
  ) {
    return ApiResponse.forbidden(c, "Cannot notify another user directly");
  }
  if (
    input.targetUserIds?.some((id) => id !== userId && !isActor)
  ) {
    return ApiResponse.forbidden(c, "Cannot notify other users directly");
  }

  // Validate target users exist so the insert never violates the FK.
  const targets = input.targetUserIds ??
    (input.targetUserId ? [input.targetUserId] : [userId]);
  if (targets.length) {
    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(inArray(usersTable.id, targets));
    if (existing.length !== targets.length) {
      return ApiResponse.notFound(c, "One or more target users not found");
    }
  }

  // A user-initiated notification can only be acted by the caller themselves.
  if (input.actorId && input.actorId !== userId) {
    return ApiResponse.forbidden(c, "Cannot act as another user");
  }
  if (input.actorId) {
    const [actor] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, input.actorId))
      .limit(1);
    if (!actor) {
      return ApiResponse.notFound(c, "Actor user not found");
    }
  }

  const id = await new NotificationService(c.get("db"), c.env).createNotification({
    ...input,
    targetUserIds: targets
  });
  const { items } = await new NotificationService(
    c.get("db"),
    c.env
  ).listNotifications(userId, { limit: 1 });
  return ApiResponse.created(c, "Notification created", {
    id,
    item: items[0] ?? null
  });
});

/**
 * POST /api/notifications/:notificationId/read
 * Mark one notification read.
 */
notificationRoutes.post("/:notificationId/read", async (c) => {
  const userId = c.get("userId");
  const notificationId = c.req.param("notificationId");
  const parsed = MarkReadSchema.safeParse({ notificationId });
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid notification id",
      parsed.error.issues
    );
  }

  const ok = await new NotificationService(c.get("db"), c.env).markRead(
    userId,
    notificationId
  );
  if (!ok) {
    return ApiResponse.notFound(c, "Notification not found or already read");
  }
  return ApiResponse.ok(c, "Notification marked read");
});

/**
 * POST /api/notifications/read-all
 * Mark all my notifications read.
 */
notificationRoutes.post("/read-all", async (c) => {
  const userId = c.get("userId");
  const changed = await new NotificationService(
    c.get("db"),
    c.env
  ).markAllRead(userId);
  return ApiResponse.ok(c, "All notifications marked read", { changed });
});

/**
 * GET /api/notifications/preferences
 * Get my notification channel/category preferences.
 */
notificationRoutes.get("/preferences", async (c) => {
  const userId = c.get("userId");
  const prefs = await new NotificationService(c.get("db"), c.env).getPreferences(
    userId
  );
  return ApiResponse.ok(c, "Preferences retrieved", prefs);
});

/**
 * PUT /api/notifications/preferences
 * Update my notification preferences.
 */
notificationRoutes.put("/preferences", async (c) => {
  const userId = c.get("userId");
  const body = await c.req.json().catch(() => null);
  const parsed = UpdatePreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid preferences",
      parsed.error.issues
    );
  }

  const prefs = await new NotificationService(
    c.get("db"),
    c.env
  ).updatePreferences(userId, parsed.data);
  return ApiResponse.ok(c, "Preferences updated", prefs);
});

/**
 * POST /api/notifications/email/test
 * Send a one-off test email through Brevo to the signed-in user. This lets a
 * user verify their address and lets operators verify the sender/API key.
 */
notificationRoutes.post("/email/test", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const [user] = await db
    .select({
      email: usersTable.email,
      firstName: usersTable.first_name
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user?.email) {
    return ApiResponse.notFound(c, "No email address found for your account");
  }

  const redis = getRedis({
    url: c.env.UPSTASH_REDIS_REST_URL,
    token: c.env.UPSTASH_REDIS_REST_TOKEN
  });
  const cooldownKey = `notif:email-test:${userId}`;
  if (redis) {
    try {
      const recent = await redis.get(cooldownKey);
      if (recent) {
        return ApiResponse.Error(
          c,
          "Please wait a minute before sending another test email",
          STATUS_CODES.TOO_MANY_REQUESTS
        );
      }
    } catch (error) {
      console.warn("Could not read email test cooldown from Redis", error);
    }
  }

  let messageId: string | undefined;
  try {
    const config = getBrevoEmailConfig(c.env);
    const result = await sendNotificationEmail({
      notificationId: `test-${crypto.randomUUID()}`,
      type: "system",
      title: "You're all set for email notifications",
      body: "This is a test email from Pinglet. When email notifications are enabled, updates like messages and friend requests will land here.",
      recipientEmail: user.email,
      recipientName: user.firstName,
      config
    });
    messageId = result.messageId;
  } catch (error) {
    if (error instanceof BrevoApiError) {
      return ApiResponse.Error(
        c,
        `Brevo could not send the test email: ${error.message}`,
        STATUS_CODES.BAD_GATEWAY
      );
    }
    if (error instanceof Error && /not configured/i.test(error.message)) {
      return ApiResponse.Error(
        c,
        "Email delivery is not configured",
        STATUS_CODES.SERVICE_UNAVAILABLE
      );
    }
    throw error;
  }

  if (redis) {
    try {
      await redis.set(cooldownKey, "1", { ex: 60 });
    } catch (error) {
      console.warn("Could not store email test cooldown in Redis", error);
    }
  }

  return ApiResponse.ok(c, "Test email sent", {
    to: user.email,
    ...(messageId ? { messageId } : {})
  });
});

/* ============================================================================
 * Channel delivery + signature verification
 * ============================================================================ */

/**
 * Perform a single channel delivery. A skipped delivery returns `delivered:
 * false` so QStash stops retrying without falsely marking the channel as
 * delivered in analytics.
 */
async function deliverChannel(
  c: Context<AppEnv>,
  userId: string,
  channel: string,
  notificationId: string
): Promise<ChannelDeliveryResult> {
  const db = c.get("db");

  if (channel === "in_app") {
    return { delivered: true }; // already durable in D1
  }

  const [notification] = await db
    .select({
      title: notificationsTable.title,
      body: notificationsTable.body,
      data: notificationsTable.data,
      type: notificationsTable.type,
      target_conversation_id: notificationsTable.target_conversation_id
    })
    .from(notificationsTable)
    .where(eq(notificationsTable.id, notificationId))
    .limit(1);

  if (!notification) {
    throw new Error(`Notification ${notificationId} not found`);
  }

  const [preference] = await db
    .select()
    .from(notificationPreferencesTable)
    .where(eq(notificationPreferencesTable.user_id, userId))
    .limit(1);

  const preferences = resolveNotificationPreferences(
    preference as Record<string, unknown> | null
  );
  const category =
    notification.type in preferences
      ? (notification.type as keyof typeof preferences)
      : null;
  if (category && preferences[category] === false) {
    return { delivered: false, reason: "category_disabled" };
  }

  if (channel === "email") {
    if (!preferences.email) {
      return { delivered: false, reason: "email_disabled" };
    }

    const [user] = await db
      .select({
        email: usersTable.email,
        firstName: usersTable.first_name
      })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    if (!user?.email) {
      return { delivered: false, reason: "missing_email" };
    }

    const config = getBrevoEmailConfig(c.env);
    const result = await sendNotificationEmail({
      notificationId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      targetConversationId: notification.target_conversation_id,
      recipientEmail: user.email,
      recipientName: user.firstName,
      config
    });
    return {
      delivered: true,
      ...(result.messageId ? { providerMessageId: result.messageId } : {})
    };
  }

  if (channel === "push") {
    if (!preferences.push) {
      return { delivered: false, reason: "push_disabled" };
    }

    const serviceAccountKey = c.env.FCM_SERVICE_ACCOUNT_KEY;
    const projectId = c.env.FCM_PROJECT_ID;
    if (!serviceAccountKey || !projectId) {
      throw new Error("FCM_SERVICE_ACCOUNT_KEY and FCM_PROJECT_ID must be configured");
    }

    let pushBody = notification.body ?? "";
    let pushData: Record<string, unknown> = {
      ...JSON.parse(notification.data ?? "{}"),
      ...(notification.target_conversation_id
        ? { conversationId: notification.target_conversation_id }
        : {}),
      type: notification.type,
      notificationId
    };

    if (notification.type === "message" && notification.target_conversation_id) {
      const [participant] = await db
        .select({
          muted: chatParticipantsTable.muted,
          unreadCount: chatParticipantsTable.unread_count
        })
        .from(chatParticipantsTable)
        .where(
          and(
            eq(
              chatParticipantsTable.conversation_id,
              notification.target_conversation_id
            ),
            eq(chatParticipantsTable.user_id, userId)
          )
        )
        .limit(1);
      if (
        !participant ||
        participant.muted === 1 ||
        participant.unreadCount === 0
      ) {
        return { delivered: false, reason: "chat_muted_or_read" };
      }

      if (participant.unreadCount > 1) {
        pushBody = `${participant.unreadCount}+ new messages`;
      }
      pushData = {
        conversationId: notification.target_conversation_id,
        seq: JSON.parse(notification.data ?? "{}").seq,
        type: notification.type
      };
    }

    const deviceTokens = await db
      .select({ token: deviceTokensTable.token })
      .from(deviceTokensTable)
      .where(eq(deviceTokensTable.user_id, userId));
    if (!deviceTokens.length) {
      return { delivered: false, reason: "no_devices" };
    }

    const result = await sendFcmPush(
      serviceAccountKey,
      projectId,
      deviceTokens.map((device) => device.token),
      notification.title,
      pushBody,
      pushData
    );

    // FCM reports uninstalled/reinstalled apps as UNREGISTERED. Remove those
    // tokens so one dead device can never keep the whole user's push fan-out
    // from reaching their current devices.
    if (result.staleTokens.length) {
      await db
        .delete(deviceTokensTable)
        .where(inArray(deviceTokensTable.token, result.staleTokens));
    }
    if (result.delivered === 0) {
      return { delivered: false, reason: "stale_devices" };
    }
    return { delivered: true };
  }

  if (channel === "sms") {
    if (!preferences.sms) {
      return { delivered: false, reason: "sms_disabled" };
    }
    // SMS provider integration goes here.
    return { delivered: false, reason: "sms_not_configured" };
  }

  return { delivered: false, reason: "unsupported_channel" };
}

/**
 * Send push notification via FCM HTTP v1 API.
 * Uses a service account key to mint an OAuth2 access token.
 *
 * Each token is sent independently: one dead token must not block delivery to
 * the user's other devices. Invalid registrations are returned to the caller so
 * they can be deleted from the device-token table.
 */
async function sendFcmPush(
  serviceAccountKey: string,
  projectId: string,
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<{ staleTokens: string[]; delivered: number }> {
  const accessToken = await getFcmAccessToken(serviceAccountKey);
  const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
  // FCM rejects empty strings in some fields, so only include a body when set.
  const visible = body ? { title, body } : { title };
  const isMessage = data.type === "message";
  const conversationId =
    typeof data.conversationId === "string" ? data.conversationId : undefined;
  const staleTokens: string[] = [];
  let delivered = 0;
  let lastRetryableError: Error | null = null;

  for (const token of tokens) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: {
            token,
            // Include a visible notification so the OS displays the message even
            // when the app is backgrounded or terminated. `data` still carries
            // the routing payload for taps.
            notification: visible,
            data: Object.fromEntries(
              Object.entries(data)
                .filter(([, value]) => value !== undefined && value !== null)
                .map(([key, value]) => [
                  key,
                  typeof value === "string" ? value : JSON.stringify(value)
                ])
            ),
            android: {
              priority: "HIGH",
              notification: {
                channelId: isMessage ? "messages" : "default",
                color: "#CF07FF",
                sound: "default",
                ...(isMessage && conversationId
                  ? { tag: conversationId }
                  : {})
              }
            },
            apns: {
              payload: {
                aps: {
                  alert: visible,
                  sound: "default",
                  "content-available": 1
                }
              }
            }
          }
        })
      });

      if (response.ok) {
        delivered += 1;
        continue;
      }

      const errorBody = await response.text();
      // UNREGISTERED (404) and INVALID_ARGUMENT (400) both mean the token will
      // never work again; anything else may be a transient FCM/network issue.
      const isInvalidToken =
        response.status === 404 ||
        (response.status === 400 &&
          (errorBody.includes("INVALID_ARGUMENT") ||
            errorBody.includes("registration token is not a valid")));

      if (isInvalidToken) {
        staleTokens.push(token);
        console.warn(
          `Removing invalid FCM token ending in ${token.slice(-6)} (${response.status})`
        );
        continue;
      }

      lastRetryableError = new Error(
        `FCM send failed (${response.status}): ${errorBody}`
      );
      console.error(lastRetryableError.message);
    } catch (error) {
      lastRetryableError =
        error instanceof Error ? error : new Error(String(error));
      console.error("FCM send request failed", lastRetryableError.message);
    }
  }

  // Let QStash retry only when every device failed for a reason that might be
  // temporary. If at least one token accepted the notification (or only stale
  // tokens were found), the delivery should be considered done.
  if (delivered === 0 && staleTokens.length === 0 && lastRetryableError) {
    throw lastRetryableError;
  }

  return { staleTokens, delivered };
}

async function getFcmAccessToken(serviceAccountKey: string): Promise<string | null> {
  const account = JSON.parse(serviceAccountKey) as {
    client_email?: string;
    private_key?: string;
  };
  if (!account.client_email || !account.private_key) {
    throw new Error("FCM service account must include client_email and private_key");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedClaim = base64UrlEncode(JSON.stringify(claim));
  const signingInput = `${encodedHeader}.${encodedClaim}`;
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(signingInput)
  );
  const encodedSignature = base64UrlEncode(new Uint8Array(signature));
  const jwt = `${signingInput}.${encodedSignature}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt
    })
  });
  if (!response.ok) {
    throw new Error(`FCM OAuth token request failed (${response.status}): ${await response.text()}`);
  }
  const result = await response.json<{ access_token?: string }>();
  if (!result.access_token) {
    throw new Error("FCM OAuth token response did not contain an access token");
  }
  return result.access_token;
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
