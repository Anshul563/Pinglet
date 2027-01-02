import { Hono } from "hono";
import { and, eq, or } from "drizzle-orm";
import {
  chatConversationsTable,
  friendRequestsTable,
  friendshipsTable,
  profilesTable,
  usersTable,
  usernamesTable
} from "../db/schema";
import { hasBlockBetween } from "../lib/user-privacy";
import { requireAuth } from "../middleware/auth";
import { getPresence } from "../services/presence";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const userRoutes = new Hono<AppEnv>();

userRoutes.use("*", requireAuth);

/**
 * GET /api/users/:userId
 * Public profile shown when tapping a user's avatar.
 */
userRoutes.get("/:userId", async (c) => {
  const viewerId = c.get("userId");
  const targetId = c.req.param("userId");
  const db = c.get("db");

  if (!/^[A-Za-z0-9_-]{8,64}$/.test(targetId)) {
    return ApiResponse.notFound(c, "User not found");
  }

  const [user] = await db
    .select({
      id: usersTable.id,
      firstName: usersTable.first_name,
      lastName: usersTable.last_name,
      username: usernamesTable.username,
      avatarKey: profilesTable.avatar_key,
      bio: profilesTable.bio,
      status: profilesTable.status,
      statusUntil: profilesTable.status_until
    })
    .from(usersTable)
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(eq(usersTable.id, targetId))
    .limit(1);

  if (!user) {
    return ApiResponse.notFound(c, "User not found");
  }

  if (viewerId !== targetId && (await hasBlockBetween(db, viewerId, targetId))) {
    return ApiResponse.notFound(c, "User not found");
  }

  const directKey = JSON.stringify([viewerId, targetId].sort());
  const [friendRows, pendingRows, conversations] = await Promise.all([
    db
      .select({
        user_id: friendshipsTable.user_id,
        friend_id: friendshipsTable.friend_id
      })
      .from(friendshipsTable)
      .where(
        or(
          and(
            eq(friendshipsTable.user_id, viewerId),
            eq(friendshipsTable.friend_id, targetId)
          ),
          and(
            eq(friendshipsTable.user_id, targetId),
            eq(friendshipsTable.friend_id, viewerId)
          )
        )
      ),
    db
      .select({
        id: friendRequestsTable.id,
        sender_id: friendRequestsTable.sender_id,
        recipient_id: friendRequestsTable.recipient_id
      })
      .from(friendRequestsTable)
      .where(
        and(
          eq(friendRequestsTable.status, "pending"),
          or(
            and(
              eq(friendRequestsTable.sender_id, viewerId),
              eq(friendRequestsTable.recipient_id, targetId)
            ),
            and(
              eq(friendRequestsTable.sender_id, targetId),
              eq(friendRequestsTable.recipient_id, viewerId)
            )
          )
        )
      )
      .limit(1),
    db
      .select({ id: chatConversationsTable.id })
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.direct_key, directKey))
      .limit(1)
  ]);

  const isFriend =
    friendRows.some(
      (row) => row.user_id === viewerId && row.friend_id === targetId
    ) &&
    friendRows.some(
      (row) => row.user_id === targetId && row.friend_id === viewerId
    );
  const pending = pendingRows[0];
  const friendshipStatus = isFriend
    ? "friends"
    : pending
      ? pending.sender_id === viewerId
        ? "request_sent"
        : "request_received"
      : "none";

  const presence =
    viewerId === targetId ? undefined : await getPresence(c.env, [targetId]);

  return ApiResponse.ok(c, "User retrieved", {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username ?? null,
    avatarUrl: user.avatarKey
      ? `/api/avatars/${encodeURIComponent(user.avatarKey)}`
      : null,
    bio: user.bio ?? null,
    status: user.status ?? "free",
    statusUntil: user.statusUntil ?? null,
    online: presence?.[targetId]?.online ?? false,
    lastSeenAt: presence?.[targetId]?.lastSeenAt ?? null,
    friendshipStatus,
    friendRequestId:
      pending && pending.sender_id === targetId ? pending.id : null,
    conversationId: conversations[0]?.id ?? null
  });
});
