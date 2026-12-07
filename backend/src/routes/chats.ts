import { Hono } from "hono";
import type { Context } from "hono";
import { and, desc, eq, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  blocksTable,
  chatConversationsTable,
  chatParticipantsTable,
  friendshipsTable,
  profilesTable,
  usersTable,
  usernamesTable
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import {
  cacheHistory,
  getCachedHistory,
  isCacheableHistoryRequest,
} from "../lib/chat-history-cache";
import { getPresence } from "../services/presence";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { CreateDirectChatSchema } from "../validators/chat";

export const chatRoutes = new Hono<AppEnv>();

chatRoutes.use("*", requireAuth);

chatRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const peerParticipant = alias(chatParticipantsTable, "peer_participant");
  const peerUser = alias(usersTable, "peer_user");
  const peerUsername = alias(usernamesTable, "peer_username");
  const peerBlock = alias(blocksTable, "peer_block");
  const conversations = await db
    .select({
      id: chatConversationsTable.id,
      createdAt: chatConversationsTable.created_at,
      participant: {
        id: peerUser.id,
        firstName: peerUser.first_name,
        lastName: peerUser.last_name,
        username: peerUsername.username,
        avatarKey: profilesTable.avatar_key
      }
    })
    .from(chatParticipantsTable)
    .innerJoin(
      chatConversationsTable,
      eq(chatConversationsTable.id, chatParticipantsTable.conversation_id)
    )
    .innerJoin(
      peerParticipant,
      and(
        eq(peerParticipant.conversation_id, chatParticipantsTable.conversation_id),
        ne(peerParticipant.user_id, userId)
      )
    )
    .innerJoin(peerUser, eq(peerUser.id, peerParticipant.user_id))
    .leftJoin(peerUsername, eq(peerUsername.user_id, peerParticipant.user_id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, peerParticipant.user_id))
    .where(
      and(
        eq(chatParticipantsTable.user_id, userId),
        notExists(
          db
            .select({ found: sql`1` })
            .from(peerBlock)
            .where(
              or(
                and(
                  eq(peerBlock.blocker_id, userId),
                  eq(peerBlock.blocked_id, peerParticipant.user_id)
                ),
                and(
                  eq(peerBlock.blocker_id, peerParticipant.user_id),
                  eq(peerBlock.blocked_id, userId)
                )
              )
            )
        )
      )
    )
    .orderBy(desc(chatConversationsTable.created_at))
    .limit(50);

  const presence = await getPresence(
    c.env,
    conversations.map((conversation) => conversation.participant.id)
  );

  return ApiResponse.ok(
    c,
    "Chats retrieved",
    conversations.map((conversation) => {
      const { avatarKey, ...participant } = conversation.participant;
      return {
        ...conversation,
        participant: {
          ...participant,
          avatarUrl: avatarKey ? `/api/avatars/${avatarKey}` : null,
          online: presence[conversation.participant.id]?.online ?? false,
          lastSeenAt: presence[conversation.participant.id]?.lastSeenAt ?? null
        }
      };
    })
  );
});

chatRoutes.get("/:conversationId", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  const db = c.get("db");
  const peerParticipant = alias(chatParticipantsTable, "peer_participant");
  const peerUser = alias(usersTable, "peer_user");
  const peerUsername = alias(usernamesTable, "peer_username");

  const [conversation] = await db
    .select({
      id: chatConversationsTable.id,
      createdAt: chatConversationsTable.created_at,
      participant: {
        id: peerUser.id,
        firstName: peerUser.first_name,
        lastName: peerUser.last_name,
        username: peerUsername.username,
        avatarKey: profilesTable.avatar_key
      }
    })
    .from(chatParticipantsTable)
    .innerJoin(
      chatConversationsTable,
      eq(chatConversationsTable.id, chatParticipantsTable.conversation_id)
    )
    .innerJoin(
      peerParticipant,
      and(
        eq(peerParticipant.conversation_id, chatParticipantsTable.conversation_id),
        ne(peerParticipant.user_id, userId)
      )
    )
    .innerJoin(peerUser, eq(peerUser.id, peerParticipant.user_id))
    .leftJoin(peerUsername, eq(peerUsername.user_id, peerParticipant.user_id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, peerParticipant.user_id))
    .where(
      and(
        eq(chatParticipantsTable.user_id, userId),
        eq(chatConversationsTable.id, conversationId)
      )
    )
    .limit(1);

  if (!conversation) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const presence = await getPresence(c.env, [conversation.participant.id]);
  const { avatarKey, ...participant } = conversation.participant;
  return ApiResponse.ok(c, "Chat retrieved", {
    ...conversation,
    participant: {
      ...participant,
      avatarUrl: avatarKey ? `/api/avatars/${avatarKey}` : null,
      online: presence[conversation.participant.id]?.online ?? false,
      lastSeenAt: presence[conversation.participant.id]?.lastSeenAt ?? null
    }
  });
});

chatRoutes.post("/direct", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = CreateDirectChatSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid chat request",
      parsed.error.issues
    );
  }

  const userId = c.get("userId");
  const db = c.get("db");
  const [recipient] = await db
    .select({
      id: usersTable.id,
      privacy: usersTable.privacy,
      username: usernamesTable.username
    })
    .from(usernamesTable)
    .innerJoin(usersTable, eq(usersTable.id, usernamesTable.user_id))
    .where(eq(usernamesTable.username, parsed.data.username))
    .limit(1);

  if (!recipient || recipient.id === userId) {
    return ApiResponse.notFound(c, "User not found");
  }

  const [block] = await db
    .select({ blocker_id: blocksTable.blocker_id })
    .from(blocksTable)
    .where(
      or(
        and(
          eq(blocksTable.blocker_id, userId),
          eq(blocksTable.blocked_id, recipient.id)
        ),
        and(
          eq(blocksTable.blocker_id, recipient.id),
          eq(blocksTable.blocked_id, userId)
        )
      )
    )
    .limit(1);
  if (block) return ApiResponse.notFound(c, "User not found");

  if (recipient.privacy === "private") {
    const friendshipRows = await db
      .select({
        user_id: friendshipsTable.user_id,
        friend_id: friendshipsTable.friend_id
      })
      .from(friendshipsTable)
      .where(
        or(
          and(
            eq(friendshipsTable.user_id, userId),
            eq(friendshipsTable.friend_id, recipient.id)
          ),
          and(
            eq(friendshipsTable.user_id, recipient.id),
            eq(friendshipsTable.friend_id, userId)
          )
        )
      );
    const mutualFriendship =
      friendshipRows.some((row) => row.user_id === userId) &&
      friendshipRows.some((row) => row.user_id === recipient.id);
    if (!mutualFriendship) {
      return ApiResponse.notFound(c, "User not found");
    }
  }

  const [firstUserId, secondUserId] = [userId, recipient.id].sort();
  const directKey = JSON.stringify([firstUserId, secondUserId]);
  const now = Date.now();
  const inserted = await db
    .insert(chatConversationsTable)
    .values({
      id: crypto.randomUUID(),
      direct_key: directKey,
      created_by: userId,
      created_at: now
    })
    .onConflictDoNothing({ target: chatConversationsTable.direct_key })
    .returning({ id: chatConversationsTable.id });
  const [conversation] = inserted.length
    ? inserted
    : await db
        .select({ id: chatConversationsTable.id })
        .from(chatConversationsTable)
        .where(eq(chatConversationsTable.direct_key, directKey))
        .limit(1);

  if (!conversation) {
    throw new Error("Chat conversation could not be created");
  }

  await db
    .insert(chatParticipantsTable)
    .values([
      {
        conversation_id: conversation.id,
        user_id: firstUserId,
        joined_at: now
      },
      {
        conversation_id: conversation.id,
        user_id: secondUserId,
        joined_at: now
      }
    ])
    .onConflictDoNothing();

  const data = {
    id: conversation.id,
    participant: {
      id: recipient.id,
      username: recipient.username
    }
  };
  return inserted.length
    ? ApiResponse.created(c, "Direct chat ready", data)
    : ApiResponse.ok(c, "Direct chat ready", data);
});

chatRoutes.get("/:conversationId/messages", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isParticipant(c, conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const requestedLimit = Number(c.req.query("limit") ?? "50");
  if (
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    requestedLimit > 100
  ) {
    return ApiResponse.unprocessable(c, "Limit must be between 1 and 100");
  }
  const cursor = c.req.query("before");
  if (cursor && !/^\d+:[\w-]{1,64}$/.test(cursor)) {
    return ApiResponse.unprocessable(c, "Invalid message cursor");
  }

  const cacheable = isCacheableHistoryRequest(requestedLimit, cursor);
  if (cacheable) {
    const cached = await getCachedHistory(c.env, conversationId);
    if (cached) {
      return ApiResponse.ok(c, "Messages retrieved", cached);
    }
  }

  const room = c.env.CHAT_ROOMS.getByName(conversationId);
  try {
    const page = await room.getMessages({
      limit: requestedLimit,
      ...(cursor && { cursor })
    });
    if (cacheable) {
      c.executionCtx.waitUntil(cacheHistory(c.env, conversationId, page));
    }
    return ApiResponse.ok(
      c,
      "Messages retrieved",
      page
    );
  } catch (error) {
    console.error("Could not retrieve chat history", error);
    return ApiResponse.Error(c, "Could not retrieve chat history");
  }
});

chatRoutes.get("/:conversationId/ws", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isParticipant(c, conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
    return ApiResponse.badRequest(c, "WebSocket upgrade required");
  }

  const headers = new Headers(c.req.raw.headers);
  headers.set("X-Chat-User", userId);
  const request = new Request(c.req.raw, { headers });
  return c.env.CHAT_ROOMS.getByName(conversationId).fetch(request);
});

async function isParticipant(
  c: Context<AppEnv>,
  conversationId: string,
  userId: string
): Promise<boolean> {
  const db = c.get("db");
  const [participant] = await db
    .select({ user_id: chatParticipantsTable.user_id })
    .from(chatParticipantsTable)
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        eq(chatParticipantsTable.user_id, userId)
      )
    )
    .limit(1);
  if (!participant) return false;

  const [peer] = await db
    .select({ user_id: chatParticipantsTable.user_id })
    .from(chatParticipantsTable)
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        ne(chatParticipantsTable.user_id, userId)
      )
    )
    .limit(1);
  return Boolean(peer && !(await isBlocked(db, userId, peer.user_id)));
}

async function isBlocked(
  db: AppEnv["Variables"]["db"],
  firstUserId: string,
  secondUserId: string
): Promise<boolean> {
  const [block] = await db
    .select({ blocker_id: blocksTable.blocker_id })
    .from(blocksTable)
    .where(
      or(
        and(
          eq(blocksTable.blocker_id, firstUserId),
          eq(blocksTable.blocked_id, secondUserId)
        ),
        and(
          eq(blocksTable.blocker_id, secondUserId),
          eq(blocksTable.blocked_id, firstUserId)
        )
      )
    )
    .limit(1);
  return Boolean(block);
}
