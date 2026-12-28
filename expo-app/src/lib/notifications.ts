import { apiRequest } from "@/lib/api";

export interface NotificationItem {
  id: string;
  type: string;
  actorId: string | null;
  targetConversationId: string | null;
  title: string;
  body: string | null;
  data: string;
  priority: string;
  createdAt: number;
  expiresAt: number | null;
  readAt: number | null;
  deliveredChannels: string[];
}

export interface NotificationListResult {
  items: NotificationItem[];
  nextCursor: string | null;
}

export interface AppUpdateNotificationData {
  kind: "app_update";
  releaseId?: string;
  versionCode?: number;
}

/**
 * Recognises `kind: "app_update"` notifications. In-app rows store `data` as a
 * JSON string, while push payloads are already parsed objects.
 */
export function parseAppUpdateNotification(
  data: unknown
): AppUpdateNotificationData | null {
  let value = data;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const payload = value as Record<string, unknown>;
  if (payload.kind !== "app_update") return null;
  return {
    kind: "app_update",
    releaseId:
      typeof payload.releaseId === "string" ? payload.releaseId : undefined,
    versionCode:
      typeof payload.versionCode === "number" ? payload.versionCode : undefined,
  };
}

/**
 * Recognises an actionable friend-request notification. The backend rewrites
 * `kind` to `friend_request_accepted`/`_declined`/`_cancelled` once the
 * request is resolved, so only pending requests expose Accept/Decline.
 */
export interface FriendRequestNotificationData {
  kind: "friend_request";
  requestId: string;
  senderId?: string;
  senderName?: string;
  senderUsername?: string | null;
}

export function parseFriendRequestNotification(
  data: unknown
): FriendRequestNotificationData | null {
  let value = data;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const payload = value as Record<string, unknown>;
  if (payload.kind !== "friend_request") return null;
  if (typeof payload.requestId !== "string" || !payload.requestId) return null;
  return {
    kind: "friend_request",
    requestId: payload.requestId,
    senderId:
      typeof payload.senderId === "string" ? payload.senderId : undefined,
    senderName:
      typeof payload.senderName === "string" ? payload.senderName : undefined,
    senderUsername:
      typeof payload.senderUsername === "string"
        ? payload.senderUsername
        : null,
  };
}

export async function getNotifications(
  limit = 50,
  cursor?: string
): Promise<NotificationListResult> {
  const url = `/api/notifications?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const result = await apiRequest<{ items: NotificationItem[]; nextCursor: string | null }>(
    "GET",
    url,
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return { items: [], nextCursor: null };
  return result.data;
}

export async function getUnseenCount(): Promise<number> {
  const result = await apiRequest<{ count: number }>(
    "GET",
    "/api/notifications/unseen-count",
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return 0;
  return result.data.count ?? 0;
}

export async function markNotificationRead(notificationId: string): Promise<boolean> {
  const result = await apiRequest(
    "POST",
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    {},
    { authenticated: true }
  );
  return !!result.success;
}

export async function markAllNotificationsRead(): Promise<number | null> {
  const result = await apiRequest<{ changed?: number }>(
    "POST",
    "/api/notifications/read-all",
    {},
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data?.changed ?? 0;
}

export interface NotificationPreferences {
  in_app: boolean;
  push: boolean;
  email: boolean;
  sms: boolean;
  mention: boolean;
  message: boolean;
  reaction: boolean;
  follow: boolean;
  system: boolean;
  reminder: boolean;
}

const PREFERENCE_KEYS = [
  "in_app",
  "push",
  "email",
  "sms",
  "mention",
  "message",
  "reaction",
  "follow",
  "system",
  "reminder",
] as const;

// The API returns the raw preference row with 0/1 integers, so normalise it
// into a typed boolean map and fall back to the server-side defaults.
function normalizePreferences(raw: unknown): NotificationPreferences | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const defaults: NotificationPreferences = {
    in_app: true,
    push: true,
    email: false,
    sms: false,
    mention: true,
    message: true,
    reaction: true,
    follow: true,
    system: true,
    reminder: true,
  };
  const result = { ...defaults };
  for (const key of PREFERENCE_KEYS) {
    const value = row[key];
    if (typeof value === "boolean") result[key] = value;
    else if (typeof value === "number") result[key] = value === 1;
  }
  return result;
}

export async function getNotificationPreferences(): Promise<NotificationPreferences | null> {
  const result = await apiRequest<unknown>(
    "GET",
    "/api/notifications/preferences",
    undefined,
    { authenticated: true }
  );
  return result.success ? normalizePreferences(result.data) : null;
}

export async function updateNotificationPreferences(
  patch: Partial<NotificationPreferences>
): Promise<NotificationPreferences | null> {
  const result = await apiRequest<unknown>(
    "PUT",
    "/api/notifications/preferences",
    patch,
    { authenticated: true }
  );
  return result.success ? normalizePreferences(result.data) : null;
}

export async function registerNotificationDevice(
  token: string,
  platform: "android" | "ios" | "web"
): Promise<boolean> {
  const result = await apiRequest(
    "POST",
    "/api/notifications/devices",
    { token, platform },
    { authenticated: true }
  );
  return !!result.success;
}

export interface TestEmailResult {
  ok: boolean;
  message: string;
  to?: string;
}

export async function sendTestEmail(): Promise<TestEmailResult> {
  const result = await apiRequest<{ to?: string; messageId?: string }>(
    "POST",
    "/api/notifications/email/test",
    {},
    { authenticated: true }
  );
  return {
    ok: !!result.success,
    message:
      result.message ||
      (result.success ? "Test email sent" : "Could not send test email"),
    ...(result.data?.to ? { to: result.data.to } : {}),
  };
}