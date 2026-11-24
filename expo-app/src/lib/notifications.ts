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

export async function markAllNotificationsRead(): Promise<number> {
  const result = await apiRequest<{ changed?: number }>(
    "POST",
    "/api/notifications/read-all",
    {},
    { authenticated: true }
  );
  return result.data?.changed ?? 0;
}