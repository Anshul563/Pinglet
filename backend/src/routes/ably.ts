import { Hono } from "hono";
import { createAblyJwt, createAblyUserJwt } from "../lib/ably";
import { isChatParticipant } from "../lib/chat-access";
import { requireAuth } from "../middleware/auth";
import { STATUS_CODES } from "../constants/status-codes";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const ablyRoutes = new Hono<AppEnv>();

ablyRoutes.use("*", requireAuth);

/**
 * Issues a short-lived Ably JWT scoped to one conversation. The device client
 * exchanges this for a realtime connection; it never sees the Ably API key.
 */
ablyRoutes.get("/token", async (c) => {
  const conversationId = c.req.query("conversationId");
  if (!conversationId) {
    return ApiResponse.badRequest(c, "conversationId is required");
  }

  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  if (!c.env.ABLY_API_KEY) {
    return ApiResponse.Error(
      c,
      "Realtime messaging is not configured",
      STATUS_CODES.SERVICE_UNAVAILABLE
    );
  }

  try {
    const token = await createAblyJwt({
      apiKey: c.env.ABLY_API_KEY,
      clientId: userId,
      conversationId
    });
    return ApiResponse.ok(c, "Ably token issued", token);
  } catch (error) {
    console.error("Could not issue Ably token", error);
    return ApiResponse.Error(c, "Could not issue Ably token");
  }
});

/**
 * Issues a token scoped to the caller's private home-list channel. The device
 * subscribes to `user:<id>` to update chat previews and unread counts live.
 */
ablyRoutes.get("/user-token", async (c) => {
  if (!c.env.ABLY_API_KEY) {
    return ApiResponse.Error(
      c,
      "Realtime updates are not configured",
      STATUS_CODES.SERVICE_UNAVAILABLE
    );
  }

  try {
    const token = await createAblyUserJwt({
      apiKey: c.env.ABLY_API_KEY,
      clientId: c.get("userId")
    });
    return ApiResponse.ok(c, "Ably user token issued", token);
  } catch (error) {
    console.error("Could not issue Ably user token", error);
    return ApiResponse.Error(c, "Could not issue Ably user token");
  }
});
