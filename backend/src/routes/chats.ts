import { Hono } from "hono";
import { and, desc, eq, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  blocksTable,
  chatConversationsTable,
  chatImagesTable,
  chatMessageHidesTable,
  chatParticipantsTable,
  friendshipsTable,
  profilesTable,
  usersTable,
  usernamesTable
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppDb } from "../db";
import { isChatParticipant } from "../lib/chat-access";
import { normalizeBlurhash } from "../lib/blurhash";
import {
  cacheHistory,
  getCachedHistory,
  isCacheableHistoryRequest,
} from "../lib/chat-history-cache";
import { publishChatListUpdate } from "../lib/ably";
import { getPresence } from "../services/presence";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import {
  CreateDirectChatSchema,
  DeleteMessageScopeSchema,
  EditMessageSchema,
  SendMessageSchema,
  SetChatMuteSchema,
  ToggleReactionSchema
} from "../validators/chat";

export const chatRoutes = new Hono<AppEnv>();

chatRoutes.use("*", requireAuth);

/** Drop messages this viewer chose to delete only for themselves. */
function withoutHiddenMessages<T extends { id: string }>(
  page: { messages: T[]; nextCursor: string | null },
  hiddenIds: Set<string>
): { messages: T[]; nextCursor: string | null } {
  if (hiddenIds.size === 0) return page;
  return {
    ...page,
    messages: page.messages.filter((message) => !hiddenIds.has(message.id))
  };
}

// Images are compressed client-side before upload; this is a hard ceiling for
// anything that slips through.
const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;

function imageExtension(mimeType: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif"
  };
  return map[mimeType] ?? "jpg";
}

/** Remove a chat image from R2 and mark its row deleted. */
async function deleteChatImage(
  env: AppEnv["Bindings"],
  db: AppDb,
  image: { id: string; r2_key: string }
): Promise<void> {
  await env.CHAT_IMAGES.delete(image.r2_key);
  await db
    .update(chatImagesTable)
    .set({ deleted_at: Date.now(), seen_at: Date.now() })
    .where(eq(chatImagesTable.id, image.id));
}

// Older conversations predate the D1 last-message projection. Backfill a small
// batch per list request from the Durable Object so existing chats show their
// real preview without making the list endpoint fan out to every room.
const CHAT_SUMMARY_BACKFILL_LIMIT = 10;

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
      lastMessage: chatConversationsTable.last_message_text,
      lastMessageAt: chatConversationsTable.last_message_at,
      lastMessageSenderId: chatConversationsTable.last_message_sender_id,
      summarySyncedAt: chatConversationsTable.summary_synced_at,
      unreadCount: chatParticipantsTable.unread_count,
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
    .orderBy(
      desc(
        sql`COALESCE(${chatConversationsTable.last_message_at}, ${chatConversationsTable.created_at})`
      )
    )
    .limit(50);

  const backfill = conversations
    .filter((conversation) => conversation.summarySyncedAt === null)
    .slice(0, CHAT_SUMMARY_BACKFILL_LIMIT);

  const summaries = new Map<
    string,
    {
      lastMessage: string | null;
      lastMessageAt: number | null;
      lastMessageSenderId: string | null;
    }
  >();

  if (backfill.length > 0) {
    const fetched = await Promise.all(
      backfill.map(async (conversation) => {
        try {
          const page = await c.env.CHAT_ROOMS.getByName(
            conversation.id
          ).getMessages({ limit: 1 });
          return { conversation, latest: page.messages[0] ?? null };
        } catch (error) {
          console.error(
            "Could not backfill chat summary",
            conversation.id,
            error
          );
          return { conversation, latest: null };
        }
      })
    );

    const now = Date.now();
    const updates = fetched.map(({ conversation, latest }) => {
      summaries.set(conversation.id, {
        lastMessage: latest?.text ?? null,
        lastMessageAt: latest?.createdAt ?? null,
        lastMessageSenderId: latest?.senderId ?? null
      });
      return db
        .update(chatConversationsTable)
        .set({
          last_message_id: latest?.id ?? null,
          last_message_text: latest?.text ?? null,
          last_message_sender_id: latest?.senderId ?? null,
          last_message_at: latest?.createdAt ?? null,
          summary_synced_at: now
        })
        .where(eq(chatConversationsTable.id, conversation.id));
    });

    try {
      await db.batch(
        updates as [
          (typeof updates)[number],
          ...(typeof updates)[number][]
        ]
      );
    } catch (error) {
      console.error("Could not persist backfilled chat summaries", error);
    }
  }

  const presence = await getPresence(
    c.env,
    conversations.map((conversation) => conversation.participant.id)
  );

  return ApiResponse.ok(
    c,
    "Chats retrieved",
    conversations.map((conversation) => {
      const { avatarKey, ...participant } = conversation.participant;
      const summary = summaries.get(conversation.id);
      return {
        id: conversation.id,
        createdAt: conversation.createdAt,
        lastMessage: summary
          ? summary.lastMessage
          : conversation.lastMessage,
        lastMessageAt: summary
          ? summary.lastMessageAt
          : conversation.lastMessageAt,
        lastMessageSenderId: summary
          ? summary.lastMessageSenderId
          : conversation.lastMessageSenderId,
        unreadCount: conversation.unreadCount,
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
      lastMessage: chatConversationsTable.last_message_text,
      lastMessageAt: chatConversationsTable.last_message_at,
      lastMessageSenderId: chatConversationsTable.last_message_sender_id,
      unreadCount: chatParticipantsTable.unread_count,
      peerLastReadAt: peerParticipant.last_read_at,
      muted: chatParticipantsTable.muted,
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
    muted: conversation.muted === 1,
    participant: {
      ...participant,
      avatarUrl: avatarKey ? `/api/avatars/${avatarKey}` : null,
      online: presence[conversation.participant.id]?.online ?? false,
      lastSeenAt: presence[conversation.participant.id]?.lastSeenAt ?? null
    }
  });
});

/**
 * POST /api/chats/:conversationId/read
 * Clear the caller's unread counter for this conversation.
 */
chatRoutes.post("/:conversationId/read", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const readAt = Date.now();
  await c
    .get("db")
    .update(chatParticipantsTable)
    .set({ unread_count: 0, last_read_at: readAt })
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        eq(chatParticipantsTable.user_id, userId)
      )
    );

  // Deliver the peer's read receipt and update the caller's home list live.
  // Both are independent after the DB write, so await them together instead
  // of paying two sequential network round trips.
  const [receiptResult, listResult] = await Promise.allSettled([
    c.env.CHAT_ROOMS.getByName(conversationId).notifyReadReceipt({
      userId,
      lastReadAt: readAt
    }),
    publishChatListUpdate(c.env, [
      {
        userId,
        payload: { conversationId, unreadCount: 0 }
      }
    ])
  ]);
  if (receiptResult.status === "rejected") {
    console.error("Could not deliver chat read receipt", receiptResult.reason);
  }
  if (listResult.status === "rejected") {
    console.error(
      "Could not publish chat list read update to Ably",
      listResult.reason
    );
  }

  return ApiResponse.ok(c, "Chat marked read", { lastReadAt: readAt });
});

chatRoutes.post("/:conversationId/mute", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  const body = await c.req.json().catch(() => null);
  const parsed = SetChatMuteSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid chat mute request",
      parsed.error.issues
    );
  }
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  await c
    .get("db")
    .update(chatParticipantsTable)
    .set({ muted: parsed.data.muted ? 1 : 0 })
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        eq(chatParticipantsTable.user_id, userId)
      )
    );

  return ApiResponse.ok(c, "Chat notification preference updated", {
    muted: parsed.data.muted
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

chatRoutes.post("/:conversationId/images", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const body = await c.req.parseBody().catch(() => null);
  if (!body) {
    return ApiResponse.unprocessable(c, "Invalid multipart body");
  }

  const file = (body.image ?? body.file) as File | undefined;
  if (!file || typeof file === "string") {
    return ApiResponse.unprocessable(c, "Missing image file (field 'image')");
  }

  let contentType = (file.type || "").toLowerCase();
  if (!contentType.startsWith("image/")) {
    const name = (file as File & { name?: string }).name || "";
    const ext = name.split(".").pop()?.toLowerCase();
    const byExt: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      heic: "image/heic",
      heif: "image/heif"
    };
    if (ext && byExt[ext]) contentType = byExt[ext];
  }
  if (!contentType.startsWith("image/")) {
    return ApiResponse.unprocessable(c, "Unsupported image type");
  }
  if (file.size === 0) {
    return ApiResponse.unprocessable(c, "Empty image file");
  }
  if (file.size > MAX_CHAT_IMAGE_BYTES) {
    return ApiResponse.unprocessable(c, "Image too large (max 10MB)");
  }

  const parseDimension = (value: unknown): number | null => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 20_000
      ? Math.round(parsed)
      : null;
  };
  const width = parseDimension(body.width);
  const height = parseDimension(body.height);
  const rawBlurHash = body.blurHash ?? body.blurhash;
  let blurHash: string | null = null;
  if (rawBlurHash !== undefined && rawBlurHash !== null && rawBlurHash !== "") {
    blurHash = normalizeBlurhash(rawBlurHash);
    if (!blurHash) {
      return ApiResponse.unprocessable(c, "Invalid blurhash");
    }
  }

  const id = crypto.randomUUID();
  const key = `chat-images/${conversationId}/${id}.${imageExtension(contentType)}`;
  try {
    await c.env.CHAT_IMAGES.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType }
    });
    await c.get("db").insert(chatImagesTable).values({
      id,
      conversation_id: conversationId,
      uploader_id: userId,
      r2_key: key,
      mime_type: contentType,
      size_bytes: file.size,
      width,
      height,
      blur_hash: blurHash,
      created_at: Date.now()
    });
  } catch (error) {
    console.error("Could not store chat image", error);
    try {
      await c.env.CHAT_IMAGES.delete(key);
    } catch {
      // Best effort; an orphan is harmless and expires with the bucket policy.
    }
    return ApiResponse.Error(c, "Could not store chat image");
  }

  return ApiResponse.created(c, "Image uploaded", {
    id,
    mimeType: contentType,
    sizeBytes: file.size,
    width,
    height,
    blurHash
  });
});

chatRoutes.post("/:conversationId/images/:imageId/seen", async (c) => {
  const conversationId = c.req.param("conversationId");
  const imageId = c.req.param("imageId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const [image] = await c
    .get("db")
    .select({
      id: chatImagesTable.id,
      uploader_id: chatImagesTable.uploader_id,
      r2_key: chatImagesTable.r2_key,
      deleted_at: chatImagesTable.deleted_at
    })
    .from(chatImagesTable)
    .where(
      and(
        eq(chatImagesTable.id, imageId),
        eq(chatImagesTable.conversation_id, conversationId)
      )
    )
    .limit(1);

  if (!image) return ApiResponse.notFound(c, "Image not found");
  if (image.uploader_id === userId) {
    return ApiResponse.forbidden(c, "You cannot mark your own image as seen");
  }
  if (image.deleted_at !== null) {
    return ApiResponse.ok(c, "Image already seen", { deleted: true });
  }

  try {
    await deleteChatImage(c.env, c.get("db"), image);
    return ApiResponse.ok(c, "Image seen", { deleted: true });
  } catch (error) {
    console.error("Could not delete a seen chat image", error);
    return ApiResponse.Error(c, "Could not mark image as seen");
  }
});

chatRoutes.get("/:conversationId/images/:imageId", async (c) => {
  const conversationId = c.req.param("conversationId");
  const imageId = c.req.param("imageId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const [image] = await c
    .get("db")
    .select({
      r2_key: chatImagesTable.r2_key,
      mime_type: chatImagesTable.mime_type,
      deleted_at: chatImagesTable.deleted_at
    })
    .from(chatImagesTable)
    .where(
      and(
        eq(chatImagesTable.id, imageId),
        eq(chatImagesTable.conversation_id, conversationId)
      )
    )
    .limit(1);

  if (!image || image.deleted_at !== null) {
    return ApiResponse.notFound(c, "Image not found");
  }

  const object = await c.env.CHAT_IMAGES.get(image.r2_key);
  if (!object) return ApiResponse.notFound(c, "Image not found");

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("content-type", image.mime_type);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("content-disposition", "inline");

  return new Response(object.body, { headers });
});

chatRoutes.get("/:conversationId/messages", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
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

  const hiddenRows = await c
    .get("db")
    .select({ messageId: chatMessageHidesTable.message_id })
    .from(chatMessageHidesTable)
    .where(
      and(
        eq(chatMessageHidesTable.conversation_id, conversationId),
        eq(chatMessageHidesTable.user_id, userId)
      )
    );
  const hiddenIds = new Set(hiddenRows.map((row) => row.messageId));

  const cacheable = isCacheableHistoryRequest(requestedLimit, cursor);
  if (cacheable) {
    const cached = await getCachedHistory(c.env, conversationId);
    if (cached) {
      return ApiResponse.ok(
        c,
        "Messages retrieved",
        withoutHiddenMessages(
          cached as { messages: { id: string }[]; nextCursor: string | null },
          hiddenIds
        )
      );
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
      withoutHiddenMessages(page, hiddenIds)
    );
  } catch (error) {
    console.error("Could not retrieve chat history", error);
    return ApiResponse.Error(c, "Could not retrieve chat history");
  }
});

chatRoutes.post("/:conversationId/messages", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const body = await c.req.json().catch(() => null);
  const parsed = SendMessageSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid message",
      parsed.error.issues
    );
  }

  const room = c.env.CHAT_ROOMS.getByName(conversationId);
  const db = c.get("db");
  let attachment:
    | {
        id: string;
        mimeType: string;
        width: number | null;
        height: number | null;
        sizeBytes: number;
        blurHash: string | null;
      }
    | undefined;

  if (parsed.data.attachmentId) {
    const [image] = await db
      .select({
        id: chatImagesTable.id,
        uploader_id: chatImagesTable.uploader_id,
        message_id: chatImagesTable.message_id,
        client_message_id: chatImagesTable.client_message_id,
        mime_type: chatImagesTable.mime_type,
        width: chatImagesTable.width,
        height: chatImagesTable.height,
        size_bytes: chatImagesTable.size_bytes,
        blur_hash: chatImagesTable.blur_hash,
        deleted_at: chatImagesTable.deleted_at
      })
      .from(chatImagesTable)
      .where(
        and(
          eq(chatImagesTable.id, parsed.data.attachmentId),
          eq(chatImagesTable.conversation_id, conversationId)
        )
      )
      .limit(1);

    if (!image || image.uploader_id !== userId) {
      return ApiResponse.notFound(c, "Image not found");
    }
    if (image.deleted_at !== null) {
      return ApiResponse.conflict(c, "This image is no longer available");
    }
    // Allow the same attachment to be re-sent with the same client id so a
    // retried request stays idempotent, but never attach it to a new message.
    if (
      image.message_id &&
      image.client_message_id !== parsed.data.clientMessageId
    ) {
      return ApiResponse.conflict(c, "This image was already sent");
    }
    attachment = {
      id: image.id,
      mimeType: image.mime_type,
      width: image.width,
      height: image.height,
      sizeBytes: image.size_bytes,
      blurHash: image.blur_hash
    };
  }

  try {
    const result = await room.sendMessage({
      userId,
      clientMessageId: parsed.data.clientMessageId,
      text: parsed.data.text ?? "",
      ...(attachment && { attachment }),
      ...(parsed.data.replyToMessageId && {
        replyToMessageId: parsed.data.replyToMessageId
      })
    });

    if (attachment) {
      // Tie the R2 object to the message so the seen endpoint and cleanup can
      // find it. A failure here is non-fatal: the message already points at the
      // attachment and the row remains downloadable.
      try {
        await db
          .update(chatImagesTable)
          .set({
            message_id: result.message.id,
            client_message_id: parsed.data.clientMessageId
          })
          .where(eq(chatImagesTable.id, attachment.id));
      } catch (error) {
        console.error("Could not link chat image to message", error);
      }
    }

    return result.duplicate
      ? ApiResponse.ok(c, "Message already sent", result.message)
      : ApiResponse.created(c, "Message sent", result.message);
  } catch (error) {
    console.error("Could not send chat message", error);
    return ApiResponse.Error(c, "Could not send chat message");
  }
});

chatRoutes.patch("/:conversationId/messages/:messageId", async (c) => {
  const conversationId = c.req.param("conversationId");
  const messageId = c.req.param("messageId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const body = await c.req.json().catch(() => null);
  const parsed = EditMessageSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid message",
      parsed.error.issues
    );
  }

  try {
    const result = await c.env.CHAT_ROOMS.getByName(conversationId).editMessage({
      userId,
      messageId,
      text: parsed.data.text
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return ApiResponse.notFound(c, "Message not found");
      }
      if (result.code === "forbidden") {
        return ApiResponse.forbidden(c, "You can only edit your own messages");
      }
      return ApiResponse.conflict(c, "This message was deleted");
    }
    return ApiResponse.ok(c, "Message updated", result.message);
  } catch (error) {
    console.error("Could not edit chat message", error);
    return ApiResponse.Error(c, "Could not edit chat message");
  }
});

chatRoutes.delete("/:conversationId/messages/:messageId", async (c) => {
  const conversationId = c.req.param("conversationId");
  const messageId = c.req.param("messageId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const parsedScope = DeleteMessageScopeSchema.safeParse(c.req.query("scope"));
  if (!parsedScope.success) {
    return ApiResponse.unprocessable(
      c,
      "scope must be 'me' or 'everyone'"
    );
  }

  if (parsedScope.data === "me") {
    await c
      .get("db")
      .insert(chatMessageHidesTable)
      .values({
        conversation_id: conversationId,
        message_id: messageId,
        user_id: userId,
        hidden_at: Date.now()
      })
      .onConflictDoNothing();
    return ApiResponse.ok(c, "Message deleted for you", { scope: "me" });
  }

  try {
    const result = await c.env.CHAT_ROOMS.getByName(conversationId).deleteMessage({
      userId,
      messageId
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return ApiResponse.notFound(c, "Message not found");
      }
      return ApiResponse.forbidden(
        c,
        "You can only delete your own messages for everyone"
      );
    }
    if (result.message.attachment) {
      // Deleting for everyone also drops the image from R2 so it cannot be
      // fetched afterwards.
      const [image] = await c
        .get("db")
        .select({ id: chatImagesTable.id, r2_key: chatImagesTable.r2_key })
        .from(chatImagesTable)
        .where(eq(chatImagesTable.id, result.message.attachment.id))
        .limit(1);
      if (image) {
        try {
          await deleteChatImage(c.env, c.get("db"), image);
        } catch (error) {
          console.error("Could not delete image for a deleted message", error);
        }
      }
    }
    return ApiResponse.ok(c, "Message deleted for everyone", result.message);
  } catch (error) {
    console.error("Could not delete chat message", error);
    return ApiResponse.Error(c, "Could not delete chat message");
  }
});

chatRoutes.post("/:conversationId/messages/:messageId/reactions", async (c) => {
  const conversationId = c.req.param("conversationId");
  const messageId = c.req.param("messageId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
    return ApiResponse.notFound(c, "Chat not found");
  }

  const body = await c.req.json().catch(() => null);
  const parsed = ToggleReactionSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid reaction",
      parsed.error.issues
    );
  }

  try {
    const result = await c.env.CHAT_ROOMS.getByName(
      conversationId
    ).toggleReaction({
      userId,
      messageId,
      emoji: parsed.data.emoji
    });
    if (!result.ok) {
      if (result.code === "not_found") {
        return ApiResponse.notFound(c, "Message not found");
      }
      return ApiResponse.conflict(c, "Cannot react to a deleted message");
    }
    return ApiResponse.ok(c, "Reaction updated", {
      messageId: result.messageId,
      reactions: result.reactions
    });
  } catch (error) {
    console.error("Could not update message reaction", error);
    return ApiResponse.Error(c, "Could not update message reaction");
  }
});

chatRoutes.get("/:conversationId/ws", async (c) => {
  const conversationId = c.req.param("conversationId");
  const userId = c.get("userId");
  if (!(await isChatParticipant(c.get("db"), conversationId, userId))) {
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
