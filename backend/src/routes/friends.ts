import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import {
  friendRequestsTable,
  friendshipsTable,
  notificationsTable,
  profilesTable,
  usersTable,
  usernamesTable
} from "../db/schema";
import type { AppDb } from "../db";
import { canSendFriendRequest, hasBlockBetween, areFriends } from "../lib/user-privacy";
import { requireAuth } from "../middleware/auth";
import { NotificationService } from "../services/notifications";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const friendRoutes = new Hono<AppEnv>();

friendRoutes.use("*", requireAuth);

const SendFriendRequestSchema = z
  .object({
    userId: z.string().min(1).max(64).optional(),
    username: z.string().min(1).max(40).optional()
  })
  .refine((value) => Boolean(value.userId || value.username), {
    message: "Provide a user id or username"
  });

type UserCard = {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  avatarUrl: string | null;
};

type FriendRequestRow = {
  id: string;
  sender_id: string;
  recipient_id: string;
  status: string;
  created_at: number;
  notification_id: string | null;
};

function toUserCard(row: {
  id: string;
  first_name: string;
  last_name: string;
  username: string | null;
  avatar_key: string | null;
}): UserCard {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    avatarUrl: row.avatar_key
      ? `/api/avatars/${encodeURIComponent(row.avatar_key)}`
      : null
  };
}

function displayName(user: UserCard): string {
  return (
    `${user.firstName} ${user.lastName}`.trim() ||
    user.username ||
    "A Pinglet user"
  );
}

async function loadUserCard(db: AppDb, userId: string): Promise<UserCard | null> {
  const [row] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      username: usernamesTable.username,
      avatar_key: profilesTable.avatar_key
    })
    .from(usersTable)
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(eq(usersTable.id, userId))
    .limit(1);
  return row ? toUserCard(row) : null;
}

function pairKey(firstUserId: string, secondUserId: string): string {
  return [firstUserId, secondUserId].sort().join(":");
}

function isPendingPairViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed:\s*friend_requests\.pair_key/i.test(message);
}

async function resolveRequestNotification(
  db: AppDb,
  env: AppEnv["Bindings"],
  request: Pick<FriendRequestRow, "notification_id" | "recipient_id">,
  status: "accepted" | "declined" | "cancelled"
): Promise<void> {
  if (!request.notification_id) return;

  const [notification] = await db
    .select({ data: notificationsTable.data })
    .from(notificationsTable)
    .where(eq(notificationsTable.id, request.notification_id))
    .limit(1);
  if (!notification) return;

  let payload: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(notification.data);
    if (parsed && typeof parsed === "object") {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    // Keep the notification readable even if its data is malformed.
  }

  const titles = {
    accepted: "Friend request accepted",
    declined: "Friend request declined",
    cancelled: "Friend request cancelled"
  } as const;

  await db
    .update(notificationsTable)
    .set({
      title: titles[status],
      data: JSON.stringify({
        ...payload,
        kind:
          status === "accepted"
            ? "friend_request_accepted"
            : status === "declined"
              ? "friend_request_declined"
              : "friend_request_cancelled"
      })
    })
    .where(eq(notificationsTable.id, request.notification_id));

  // markRead also decrements the Redis unseen counter, which a raw D1 update
  // would leave stale.
  await new NotificationService(db, env).markRead(
    request.recipient_id,
    request.notification_id
  );
}

/**
 * GET /api/friends
 * Accepted friends, returned as compact user cards.
 */
friendRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const reciprocal = alias(friendshipsTable, "friends_reciprocal");

  const rows = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      username: usernamesTable.username,
      avatar_key: profilesTable.avatar_key
    })
    .from(friendshipsTable)
    .innerJoin(
      reciprocal,
      and(
        eq(reciprocal.user_id, friendshipsTable.friend_id),
        eq(reciprocal.friend_id, friendshipsTable.user_id)
      )
    )
    .innerJoin(usersTable, eq(usersTable.id, friendshipsTable.friend_id))
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(eq(friendshipsTable.user_id, userId))
    .orderBy(usersTable.first_name, usersTable.last_name, usersTable.id);

  return ApiResponse.ok(c, "Friends retrieved", rows.map(toUserCard));
});

/**
 * GET /api/friends/requests
 * Pending incoming and outgoing friend requests.
 */
friendRoutes.get("/requests", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");

  const incomingRows = await db
    .select({
      id: friendRequestsTable.id,
      created_at: friendRequestsTable.created_at,
      user_id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      username: usernamesTable.username,
      avatar_key: profilesTable.avatar_key
    })
    .from(friendRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, friendRequestsTable.sender_id))
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(
      and(
        eq(friendRequestsTable.recipient_id, userId),
        eq(friendRequestsTable.status, "pending"),
        sql`NOT EXISTS (
          SELECT 1 FROM blocks request_block
          WHERE (request_block.blocker_id = ${userId} AND request_block.blocked_id = ${friendRequestsTable.sender_id})
             OR (request_block.blocker_id = ${friendRequestsTable.sender_id} AND request_block.blocked_id = ${userId})
        )`
      )
    )
    .orderBy(desc(friendRequestsTable.created_at));

  const outgoingRows = await db
    .select({
      id: friendRequestsTable.id,
      created_at: friendRequestsTable.created_at,
      user_id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      username: usernamesTable.username,
      avatar_key: profilesTable.avatar_key
    })
    .from(friendRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, friendRequestsTable.recipient_id))
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(
      and(
        eq(friendRequestsTable.sender_id, userId),
        eq(friendRequestsTable.status, "pending"),
        sql`NOT EXISTS (
          SELECT 1 FROM blocks request_block
          WHERE (request_block.blocker_id = ${userId} AND request_block.blocked_id = ${friendRequestsTable.recipient_id})
             OR (request_block.blocker_id = ${friendRequestsTable.recipient_id} AND request_block.blocked_id = ${userId})
        )`
      )
    )
    .orderBy(desc(friendRequestsTable.created_at));

  return ApiResponse.ok(c, "Friend requests retrieved", {
    incoming: incomingRows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      sender: toUserCard(row)
    })),
    outgoing: outgoingRows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      recipient: toUserCard(row)
    }))
  });
});

/**
 * POST /api/friends/requests
 * Send a friend request, subject to the recipient's friend-request privacy.
 */
friendRoutes.post("/requests", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = SendFriendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Provide a valid user to add",
      parsed.error.issues
    );
  }

  const userId = c.get("userId");
  const db = c.get("db");
  const input = parsed.data;

  let targetId = input.userId ?? null;
  if (!targetId && input.username) {
    const username = input.username.trim().replace(/^@/, "").toLowerCase();
    const [row] = await db
      .select({ id: usersTable.id })
      .from(usernamesTable)
      .innerJoin(usersTable, eq(usersTable.id, usernamesTable.user_id))
      .where(eq(usernamesTable.username, username))
      .limit(1);
    targetId = row?.id ?? null;
  }

  if (!targetId) return ApiResponse.notFound(c, "User not found");
  if (targetId === userId) {
    return ApiResponse.unprocessable(c, "You cannot add yourself");
  }

  const target = await loadUserCard(db, targetId);
  if (!target) return ApiResponse.notFound(c, "User not found");

  if (await hasBlockBetween(db, userId, targetId)) {
    return ApiResponse.notFound(c, "User not found");
  }
  if (await areFriends(db, userId, targetId)) {
    return ApiResponse.conflict(c, "You are already friends");
  }

  const [existingPending] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.pair_key, pairKey(userId, targetId)),
        eq(friendRequestsTable.status, "pending")
      )
    )
    .limit(1);

  if (existingPending) {
    if (existingPending.sender_id === userId) {
      return ApiResponse.ok(c, "Friend request already sent", {
        id: existingPending.id,
        status: "pending",
        outgoing: true,
        recipient: target
      });
    }
    return ApiResponse.ok(c, "This person already sent you a friend request", {
      id: existingPending.id,
      status: "pending",
      incoming: true,
      recipient: target
    });
  }

  if (!(await canSendFriendRequest(db, userId, targetId))) {
    return ApiResponse.forbidden(c, "This person is not accepting friend requests");
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    await db.insert(friendRequestsTable).values({
      id,
      sender_id: userId,
      recipient_id: targetId,
      pair_key: pairKey(userId, targetId),
      status: "pending",
      created_at: now
    });
  } catch (error) {
    if (!isPendingPairViolation(error)) throw error;
    // Another request for the same pair won the race. Return that request
    // instead of failing the caller.
    const [raced] = await db
      .select()
      .from(friendRequestsTable)
      .where(
        and(
          eq(friendRequestsTable.pair_key, pairKey(userId, targetId)),
          eq(friendRequestsTable.status, "pending")
        )
      )
      .limit(1);
    if (!raced) {
      return ApiResponse.conflict(c, "Could not send friend request");
    }
    return ApiResponse.ok(
      c,
      raced.sender_id === userId
        ? "Friend request already sent"
        : "This person already sent you a friend request",
      {
        id: raced.id,
        status: "pending",
        incoming: raced.sender_id !== userId,
        outgoing: raced.sender_id === userId,
        recipient: target
      }
    );
  }

  const sender = await loadUserCard(db, userId);
  if (sender) {
    try {
      const notificationId = await new NotificationService(
        db,
        c.env
      ).createNotification({
        type: "follow",
        actorId: userId,
        targetUserId: targetId,
        title: "New friend request",
        body: `${displayName(sender)} wants to be friends`,
        data: {
          kind: "friend_request",
          requestId: id,
          senderId: userId,
          senderName: displayName(sender),
          senderUsername: sender.username
        },
        channels: ["in_app", "push", "email"]
      });
      await db
        .update(friendRequestsTable)
        .set({ notification_id: notificationId })
        .where(eq(friendRequestsTable.id, id));
    } catch (error) {
      // The request itself is already saved; a push/QStash failure must not
      // turn a successful friend request into an error.
      console.error("Could not create friend request notification", error);
    }
  }

  return ApiResponse.created(c, "Friend request sent", {
    id,
    status: "pending",
    outgoing: true,
    recipient: target
  });
});

/**
 * POST /api/friends/requests/:requestId/accept
 */
friendRoutes.post("/requests/:requestId/accept", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const requestId = c.req.param("requestId");

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(eq(friendRequestsTable.id, requestId))
    .limit(1);

  if (!request || request.recipient_id !== userId) {
    return ApiResponse.notFound(c, "Friend request not found");
  }

  if (request.status === "accepted") {
    return ApiResponse.ok(c, "Friend request already accepted", {
      requestId,
      friend: await loadUserCard(db, request.sender_id)
    });
  }
  if (request.status !== "pending") {
    return ApiResponse.conflict(c, "This friend request is no longer pending");
  }
  if (await hasBlockBetween(db, userId, request.sender_id)) {
    return ApiResponse.notFound(c, "Friend request not found");
  }

  const now = Date.now();
  await db
    .insert(friendshipsTable)
    .values([
      {
        user_id: request.sender_id,
        friend_id: request.recipient_id,
        created_at: now
      },
      {
        user_id: request.recipient_id,
        friend_id: request.sender_id,
        created_at: now
      }
    ])
    .onConflictDoNothing();

  await db
    .update(friendRequestsTable)
    .set({ status: "accepted", responded_at: now })
    .where(
      and(
        eq(friendRequestsTable.id, requestId),
        eq(friendRequestsTable.status, "pending")
      )
    );

  await resolveRequestNotification(db, c.env, request, "accepted");

  const recipient = await loadUserCard(db, userId);
  if (recipient) {
    try {
      await new NotificationService(db, c.env).createNotification({
        type: "follow",
        actorId: userId,
        targetUserId: request.sender_id,
        title: "Friend request accepted",
        body: `${displayName(recipient)} accepted your friend request`,
        data: {
          kind: "friend_request_accepted",
          requestId,
          friendId: userId,
          friendName: displayName(recipient),
          friendUsername: recipient.username
        },
        channels: ["in_app", "push", "email"]
      });
    } catch (error) {
      console.error("Could not notify the friend request sender", error);
    }
  }

  return ApiResponse.ok(c, "Friend request accepted", {
    requestId,
    friend: recipient
  });
});

/**
 * POST /api/friends/requests/:requestId/decline
 */
friendRoutes.post("/requests/:requestId/decline", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const requestId = c.req.param("requestId");

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(eq(friendRequestsTable.id, requestId))
    .limit(1);

  if (!request || request.recipient_id !== userId) {
    return ApiResponse.notFound(c, "Friend request not found");
  }
  if (request.status === "declined") {
    return ApiResponse.ok(c, "Friend request already declined");
  }
  if (request.status !== "pending") {
    return ApiResponse.conflict(c, "This friend request is no longer pending");
  }

  await db
    .update(friendRequestsTable)
    .set({ status: "declined", responded_at: Date.now() })
    .where(
      and(
        eq(friendRequestsTable.id, requestId),
        eq(friendRequestsTable.status, "pending")
      )
    );

  await resolveRequestNotification(db, c.env, request, "declined");
  return ApiResponse.ok(c, "Friend request declined");
});

/**
 * DELETE /api/friends/requests/:requestId
 * Cancels an outgoing request that has not been answered yet.
 */
friendRoutes.delete("/requests/:requestId", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const requestId = c.req.param("requestId");

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(eq(friendRequestsTable.id, requestId))
    .limit(1);

  if (!request || request.sender_id !== userId) {
    return ApiResponse.notFound(c, "Friend request not found");
  }
  if (request.status !== "pending") {
    return ApiResponse.conflict(c, "This friend request is no longer pending");
  }

  await db
    .update(friendRequestsTable)
    .set({ status: "cancelled", responded_at: Date.now() })
    .where(
      and(
        eq(friendRequestsTable.id, requestId),
        eq(friendRequestsTable.status, "pending")
      )
    );

  await resolveRequestNotification(db, c.env, request, "cancelled");
  return ApiResponse.ok(c, "Friend request cancelled");
});
