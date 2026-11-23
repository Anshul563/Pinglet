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
