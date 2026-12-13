import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth";
import type { AppEnv } from "../../types";
import { ApiResponse } from "../../utils/api-response";
import { NotificationService } from "../../services/notifications";
import { usersTable } from "../../db/schema";
import { eq } from "drizzle-orm";

export const adminRoutes = new Hono<AppEnv>();

/**
 * Admin-only middleware: require an authenticated user whose role is "admin".
 */
adminRoutes.use("*", requireAuth, async (c, next) => {
  const userId = c.get("userId");
  const db = c.get("db");

  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user || user.role !== "admin") {
    return ApiResponse.forbidden(c, "Admin access required");
  }

  await next();
});

const TargetUserSchema = z.object({
  userId: z.string().min(1).max(128)
});

const DAY_MS = 86_400_000;
// The dashboard trend chart shows a rolling 30-day window.
const SERIES_DAYS = 30;

type TotalsRow = {
  allTime: number;
  today: number;
  yesterday: number;
  last7: number;
  previous7: number;
  last30: number;
  previous30: number;
};

type DeliveryRow = {
  deliveries: number;
  uniqueRecipients: number;
  reads: number;
  push: number;
  email: number;
  sms: number;
};

type DailyCountRow = { day: string; count: number };
type DailyDeliveryRow = { day: string; count: number; reads: number };
type TypeCountRow = { type: string; count: number };
type TopNotificationRow = {
  id: string;
  title: string;
  type: string;
  createdAt: number;
  recipients: number;
  reads: number;
};

function toUtcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * GET /api/admin/notifications/stats
 *
 * Aggregated delivery analytics for the admin notifications dashboard. All
 * counts come straight from D1 so they stay accurate without extra tracking:
 * `notifications` holds one row per logical send and `notification_recipients`
 * holds per-user delivery + read state.
 */
adminRoutes.get("/stats", async (c) => {
  const d1 = c.env.DB;
  const now = Date.now();
  const startOfToday = Math.floor(now / DAY_MS) * DAY_MS;
  const startOfYesterday = startOfToday - DAY_MS;
  const startOf7 = startOfToday - 6 * DAY_MS;
  const startOfPrevious7 = startOf7 - 7 * DAY_MS;
  const startOf30 = startOfToday - (SERIES_DAYS - 1) * DAY_MS;
  const startOfPrevious30 = startOf30 - SERIES_DAYS * DAY_MS;

  const [
    totalsResult,
    deliveryResult,
    broadcastResult,
    dailyNotificationsResult,
    dailyDeliveriesResult,
    typesResult,
    topResult
  ] = await Promise.all([
    d1.prepare(
      `SELECT
         COUNT(*) AS allTime,
         COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS today,
         COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS yesterday,
         COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS last7,
         COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS previous7,
         COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS last30,
         COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS previous30
       FROM notifications`
    )
      .bind(
        startOfToday,
        startOfYesterday,
        startOfToday,
        startOf7,
        startOfPrevious7,
        startOf7,
        startOf30,
        startOfPrevious30,
        startOf30
      )
      .first<TotalsRow>(),
    d1.prepare(
      `SELECT
         COUNT(*) AS deliveries,
         COUNT(DISTINCT user_id) AS uniqueRecipients,
         COALESCE(SUM(CASE WHEN read_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reads,
         COALESCE(SUM(CASE WHEN delivered_channels LIKE '%"push"%' THEN 1 ELSE 0 END), 0) AS push,
         COALESCE(SUM(CASE WHEN delivered_channels LIKE '%"email"%' THEN 1 ELSE 0 END), 0) AS email,
         COALESCE(SUM(CASE WHEN delivered_channels LIKE '%"sms"%' THEN 1 ELSE 0 END), 0) AS sms
       FROM notification_recipients`
    ).first<DeliveryRow>(),
    d1.prepare(
      `SELECT COUNT(*) AS count FROM (
         SELECT notification_id
         FROM notification_recipients
         GROUP BY notification_id
         HAVING COUNT(*) > 1
       )`
    ).first<{ count: number }>(),
    d1.prepare(
      `SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS count
       FROM notifications
       WHERE created_at >= ?
       GROUP BY day`
    )
      .bind(startOf30)
      .all<DailyCountRow>(),
    d1.prepare(
      `SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS count,
              COALESCE(SUM(CASE WHEN read_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reads
       FROM notification_recipients
       WHERE created_at >= ?
       GROUP BY day`
    )
      .bind(startOf30)
      .all<DailyDeliveryRow>(),
    d1.prepare(
      `SELECT type, COUNT(*) AS count
       FROM notifications
       WHERE created_at >= ?
       GROUP BY type
       ORDER BY count DESC`
    )
      .bind(startOf30)
      .all<TypeCountRow>(),
    d1.prepare(
      `SELECT n.id, n.title, n.type, n.created_at AS createdAt,
              COUNT(r.user_id) AS recipients,
              COALESCE(SUM(CASE WHEN r.read_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reads
       FROM notifications n
       JOIN notification_recipients r ON r.notification_id = n.id
       WHERE n.created_at >= ?
       GROUP BY n.id
       ORDER BY recipients DESC, n.created_at DESC
       LIMIT 6`
    )
      .bind(startOf30)
      .all<TopNotificationRow>()
  ]);

  const totals: TotalsRow = {
    allTime: totalsResult?.allTime ?? 0,
    today: totalsResult?.today ?? 0,
    yesterday: totalsResult?.yesterday ?? 0,
    last7: totalsResult?.last7 ?? 0,
    previous7: totalsResult?.previous7 ?? 0,
    last30: totalsResult?.last30 ?? 0,
    previous30: totalsResult?.previous30 ?? 0
  };

  const delivery: DeliveryRow = {
    deliveries: deliveryResult?.deliveries ?? 0,
    uniqueRecipients: deliveryResult?.uniqueRecipients ?? 0,
    reads: deliveryResult?.reads ?? 0,
    push: deliveryResult?.push ?? 0,
    email: deliveryResult?.email ?? 0,
    sms: deliveryResult?.sms ?? 0
  };

  const notificationsByDay = new Map(
    (dailyNotificationsResult.results ?? []).map((row) => [row.day, row.count])
  );
  const deliveriesByDay = new Map(
    (dailyDeliveriesResult.results ?? []).map((row) => [
      row.day,
      { count: row.count, reads: row.reads }
    ])
  );

  const daily = Array.from({ length: SERIES_DAYS }, (_, index) => {
    const date = toUtcDay(startOf30 + index * DAY_MS);
    const delivered = deliveriesByDay.get(date);
    return {
      date,
      notifications: notificationsByDay.get(date) ?? 0,
      recipients: delivered?.count ?? 0,
      reads: delivered?.reads ?? 0
    };
  });

  const readRate = delivery.deliveries
    ? Math.round((delivery.reads / delivery.deliveries) * 1000) / 10
    : 0;

  return ApiResponse.ok(c, "Notification stats retrieved", {
    generatedAt: now,
    totals: {
      ...totals,
      broadcasts: broadcastResult?.count ?? 0,
      deliveries: delivery.deliveries,
      uniqueRecipients: delivery.uniqueRecipients,
      reads: delivery.reads,
      readRate
    },
    trend: {
      today: percentChange(totals.today, totals.yesterday),
      last7: percentChange(totals.last7, totals.previous7),
      last30: percentChange(totals.last30, totals.previous30)
    },
    daily,
    channels: [
      // Every recipient row is an inbox item, so in-app delivery equals the
      // number of fan-out rows. External channels are tracked in
      // `delivered_channels` once QStash confirms delivery.
      { channel: "in_app", count: delivery.deliveries },
      { channel: "push", count: delivery.push },
      { channel: "email", count: delivery.email },
      { channel: "sms", count: delivery.sms }
    ],
    types: typesResult.results ?? [],
    topNotifications: (topResult.results ?? []).map((row) => ({
      ...row,
      readRate: row.recipients
        ? Math.round((row.reads / row.recipients) * 1000) / 10
        : 0
    }))
  });
});

const AdminCreateNotificationSchema = z.object({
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
  targetConversationId: z.string().min(1).max(128).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  channels: z
    .array(z.enum(["in_app", "push", "email", "sms"]))
    .default(["in_app", "push"]),
  ttlMs: z.number().int().positive().optional(),
  targetUserId: z.string().min(1).max(128).optional(),
  broadcast: z.boolean().default(false)
});

/**
 * POST /api/admin/notifications
 *
 * Body:
 * { type, title, body?, priority?, channels?, ttlMs?, targetUserId? }
 * or
 * { type, title, body?, priority?, channels?, broadcast: true }
 *
 * When `broadcast: true` is set, the notification is fanned out to every user.
 * Otherwise a single `targetUserId` must be provided.
 */
adminRoutes.post("/", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = AdminCreateNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid notification details",
      parsed.error.issues
    );
  }

  const { targetUserId, broadcast: isBroadcast, ...input } = parsed.data;
  let targetUserIds: string[];

  if (isBroadcast) {
    const allUsers = await db
      .select({ id: usersTable.id })
      .from(usersTable);
    targetUserIds = allUsers.map((u) => u.id);
  } else {
    const targetParsed = TargetUserSchema.safeParse({ userId: targetUserId });
    if (!targetParsed.success) {
      return ApiResponse.unprocessable(
        c,
        "targetUserId is required for single-user notifications",
        targetParsed.error.issues
      );
    }
    const [targetUser] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, targetParsed.data.userId))
      .limit(1);
    if (!targetUser) {
      return ApiResponse.notFound(c, "Target user not found");
    }
    targetUserIds = [targetUser.id];
  }

  const notification = await new NotificationService(db, c.env).createNotification({
    ...input,
    actorId: input.actorId ?? userId,
    targetUserIds
  });

  return ApiResponse.created(c, "Notification sent", {
    id: notification,
    recipientCount: targetUserIds.length,
    broadcast: isBroadcast
  });
});

export default adminRoutes;
