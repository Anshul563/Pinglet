import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import {
  getPresence,
  markUserOffline,
  markUserOnline,
} from "../services/presence";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const presenceRoutes = new Hono<AppEnv>();

presenceRoutes.use("*", requireAuth);

const PresenceQuerySchema = z.object({
  userIds: z.string().trim().min(1).max(4000),
});

/**
 * POST /api/presence/heartbeat
 * Mark the current user online and refresh their last-seen timestamp.
 */
presenceRoutes.post("/heartbeat", async (c) => {
  await markUserOnline(c.env, c.get("userId"));
  return ApiResponse.ok(c, "Presence updated", { online: true });
});

/**
 * POST /api/presence/offline
 * Mark the current user offline immediately (background/log out).
 */
presenceRoutes.post("/offline", async (c) => {
  await markUserOffline(c.env, c.get("userId"));
  return ApiResponse.ok(c, "Presence updated", { online: false });
});

/**
 * GET /api/presence?userIds=id1,id2
 * Presence snapshot for the requested users.
 */
presenceRoutes.get("/", async (c) => {
  const parsed = PresenceQuerySchema.safeParse({
    userIds: c.req.query("userIds"),
  });
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "userIds query parameter is required");
  }

  const userIds = parsed.data.userIds
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (userIds.length === 0 || userIds.length > 100) {
    return ApiResponse.unprocessable(
      c,
      "Provide between 1 and 100 user IDs"
    );
  }
  if (userIds.some((id) => !/^[A-Za-z0-9_-]{8,64}$/.test(id))) {
    return ApiResponse.unprocessable(c, "Invalid user ID");
  }

  const presence = await getPresence(c.env, userIds);
  return ApiResponse.ok(c, "Presence retrieved", presence);
});
