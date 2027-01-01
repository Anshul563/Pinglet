import { DurableObject } from "cloudflare:workers";
import { and, eq, ne, sql } from "drizzle-orm";
import { createDb } from "../db";
import {
  chatConversationsTable,
  chatParticipantsTable,
  usernamesTable,
  usersTable
} from "../db/schema";
import {
  publishChatListUpdate,
  publishChatMessage,
  publishChatMessageDeleted,
  publishChatMessageReactions,
  publishChatMessageUpdated,
  publishReadReceipt,
  publishTypingEvent
} from "../lib/ably";
import { invalidateHistoryCache } from "../lib/chat-history-cache";
import { NotificationService } from "../services/notifications";
import type { AppEnv } from "../types";

type ChatReplyPreview = {
  id: string;
  senderId: string;
  text: string;
};

type ChatReaction = {
  emoji: string;
  userIds: string[];
};

/** Snapshot of an uploaded image attached to a message. */
export type ChatMessageAttachment = {
  id: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  blurHash: string | null;
};

type ChatRoomMessage = {
  id: string;
  senderId: string;
  clientMessageId: string;
  type: "message" | "ping_reply";
  pingId: string | null;
  pingThumbnailUrl: string | null;
  text: string;
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
  replyTo: ChatReplyPreview | null;
  reactions: ChatReaction[];
  attachment: ChatMessageAttachment | null;
};

export const DELETED_MESSAGE_TEXT = "This message was deleted";

type SendMessageInput = {
  userId: string;
  clientMessageId: string;
  text: string;
  type?: "message" | "ping_reply";
  pingId?: string;
  replyToMessageId?: string;
  attachment?: ChatMessageAttachment;
};

type SendMessageResult = {
  message: ChatRoomMessage;
  duplicate: boolean;
};

type StoredReactionRow = {
  message_id: string;
  emoji: string;
  user_id: string;
};

type StoredMessage = {
  id: string;
  sender_id: string;
  client_message_id: string;
  type?: "message" | "ping_reply";
  ping_id?: string | null;
  body: string;
  created_at: number;
  edited_at: number | null;
  deleted_at: number | null;
  reply_to_id: string | null;
  reply_to_sender_id: string | null;
  reply_to_body: string | null;
  attachment_json: string | null;
};

type EditMessageInput = {
  userId: string;
  messageId: string;
  text: string;
};

type DeleteMessageInput = {
  userId: string;
  messageId: string;
};

type MessageActionFailure = {
  ok: false;
  code: "not_found" | "forbidden" | "deleted";
};

type EditMessageResult =
  | { ok: true; message: ChatRoomMessage }
  | MessageActionFailure;

type DeleteMessageResult =
  | { ok: true; message: ChatRoomMessage }
  | MessageActionFailure;

type ToggleReactionInput = {
  userId: string;
  messageId: string;
  emoji: string;
};

type ToggleReactionResult =
  | { ok: true; messageId: string; reactions: ChatReaction[] }
  | MessageActionFailure;

type ChatSocketAttachment = {
  userId: string;
};

type MessagePageRequest = {
  limit: number;
  cursor?: string;
};

type ReadReceiptInput = {
  userId: string;
  lastReadAt: number;
};

type ChatRoomEnvironment = AppEnv["Bindings"];

export class ChatRoom extends DurableObject<ChatRoomEnvironment> {
  constructor(ctx: DurableObjectState, env: ChatRoomEnvironment) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY NOT NULL,
          sender_id TEXT NOT NULL,
          client_message_id TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'message' CHECK (type IN ('message', 'ping_reply')),
          ping_id TEXT,
          body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
          created_at INTEGER NOT NULL,
          edited_at INTEGER,
          deleted_at INTEGER,
          reply_to_id TEXT,
          reply_to_sender_id TEXT,
          reply_to_body TEXT,
          attachment_json TEXT,
          UNIQUE (sender_id, client_message_id)
        )
      `);
      ctx.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC, id DESC)"
      );

      // Rooms created before a column existed already have the table, so add
      // new columns in place.
      const messageColumns = new Set(
        ctx.storage.sql
          .exec<{ name: string }>("PRAGMA table_info(messages)")
          .toArray()
          .map((column) => column.name)
      );
      if (!messageColumns.has("type")) {
        ctx.storage.sql.exec(
          "ALTER TABLE messages ADD COLUMN type TEXT NOT NULL DEFAULT 'message' CHECK (type IN ('message', 'ping_reply'))"
        );
      }
      if (!messageColumns.has("ping_id")) {
        ctx.storage.sql.exec("ALTER TABLE messages ADD COLUMN ping_id TEXT");
      }
      if (!messageColumns.has("edited_at")) {
        ctx.storage.sql.exec("ALTER TABLE messages ADD COLUMN edited_at INTEGER");
      }
      if (!messageColumns.has("deleted_at")) {
        ctx.storage.sql.exec("ALTER TABLE messages ADD COLUMN deleted_at INTEGER");
      }
      if (!messageColumns.has("reply_to_id")) {
        ctx.storage.sql.exec("ALTER TABLE messages ADD COLUMN reply_to_id TEXT");
      }
      if (!messageColumns.has("reply_to_sender_id")) {
        ctx.storage.sql.exec(
          "ALTER TABLE messages ADD COLUMN reply_to_sender_id TEXT"
        );
      }
      if (!messageColumns.has("reply_to_body")) {
        ctx.storage.sql.exec("ALTER TABLE messages ADD COLUMN reply_to_body TEXT");
      }
      if (!messageColumns.has("attachment_json")) {
        ctx.storage.sql.exec(
          "ALTER TABLE messages ADD COLUMN attachment_json TEXT"
        );
      }

      // One row per (message, user, emoji). A user can add several emoji to a
      // message but only once per emoji, which `toggleReaction` relies on.
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS message_reactions (
          message_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          emoji TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          PRIMARY KEY (message_id, user_id, emoji)
        )
      `);
      ctx.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS idx_message_reactions_message ON message_reactions(message_id, created_at)"
      );
    });
  }

  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get("X-Chat-User");
    const upgrade = request.headers.get("Upgrade")?.toLowerCase();
    if (!userId || upgrade !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }

    const connectedSockets = this.ctx.getWebSockets();
    const onlineUserIds = [
      ...new Set(
        connectedSockets
          .map(getSocketUserId)
          .filter((connectedUserId): connectedUserId is string =>
            Boolean(connectedUserId && connectedUserId !== userId)
          )
      )
    ];
    const userWasOnline = connectedSockets.some(
      (socket) => getSocketUserId(socket) === userId
    );
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId } satisfies ChatSocketAttachment);

    sendEvent(server, { type: "presence", onlineUserIds }, "presence");
    if (!userWasOnline) {
      for (const connectedSocket of connectedSockets) {
        sendEvent(
          connectedSocket,
          { type: "presence", userId, status: "online" },
          "presence"
        );
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  getMessages({ limit, cursor }: MessagePageRequest): {
    messages: ChatRoomMessage[];
    nextCursor: string | null;
  } {
    const cursorParts = cursor?.split(":");
    const beforeCreatedAt = cursorParts ? Number(cursorParts[0]) : null;
    const beforeId = cursorParts?.slice(1).join(":") || null;

    if (
      cursorParts &&
      (!Number.isSafeInteger(beforeCreatedAt) ||
        beforeCreatedAt === null ||
        !beforeId ||
        beforeId.length > 64)
    ) {
      throw new Error("Invalid message cursor");
    }

    const rows = cursorParts
      ? this.ctx.storage.sql
          .exec<StoredMessage>(
            `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                    edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                    attachment_json
             FROM messages
             WHERE created_at < ? OR (created_at = ? AND id < ?)
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
            beforeCreatedAt,
            beforeCreatedAt,
            beforeId,
            limit
          )
          .toArray()
      : this.ctx.storage.sql
          .exec<StoredMessage>(
            `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                    edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                    attachment_json
             FROM messages
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
            limit
          )
          .toArray();

    const reactionsByMessage = this.readReactions(rows.map((row) => row.id));
    const messages = rows
      .reverse()
      .map((row) => toPublicMessage(row, reactionsByMessage.get(row.id) ?? []));
    const oldest = messages[0];

    return {
      messages,
      nextCursor:
        rows.length === limit && oldest
          ? `${oldest.createdAt}:${oldest.id}`
          : null
    };
  }

  /**
   * Loads the reaction summaries for a set of messages in one query so a page
   * of history does not fan out into one query per message. Emoji keep the
   * order their first reaction was added, which keeps pills stable in the UI.
   */
  private readReactions(messageIds: string[]): Map<string, ChatReaction[]> {
    const reactionsByMessage = new Map<string, ChatReaction[]>();
    if (messageIds.length === 0) return reactionsByMessage;

    const placeholders = messageIds.map(() => "?").join(", ");
    const rows = this.ctx.storage.sql
      .exec<StoredReactionRow>(
        `SELECT message_id, emoji, user_id
         FROM message_reactions
         WHERE message_id IN (${placeholders})
         ORDER BY created_at ASC, rowid ASC`,
        ...messageIds
      )
      .toArray();

    for (const row of rows) {
      let reactions = reactionsByMessage.get(row.message_id);
      if (!reactions) {
        reactions = [];
        reactionsByMessage.set(row.message_id, reactions);
      }
      const existing = reactions.find(
        (reaction) => reaction.emoji === row.emoji
      );
      if (existing) {
        if (!existing.userIds.includes(row.user_id)) {
          existing.userIds.push(row.user_id);
        }
      } else {
        reactions.push({ emoji: row.emoji, userIds: [row.user_id] });
      }
    }

    return reactionsByMessage;
  }

  async notifyReadReceipt({
    userId,
    lastReadAt
  }: ReadReceiptInput): Promise<void> {
    const conversationId = this.ctx.id.name as string;
    for (const socket of this.ctx.getWebSockets()) {
      if (getSocketUserId(socket) !== userId) {
        sendEvent(
          socket,
          { type: "read", userId, lastReadAt },
          "chat read receipt"
        );
      }
    }
    // Await the publish so the caller can be sure the peer's Ably connection
    // received the receipt; a dropped fire-and-forget publish is what left
    // messages stuck on "sent".
    try {
      await publishReadReceipt(this.env, conversationId, { userId, lastReadAt });
    } catch (error) {
      console.error("Could not publish chat read receipt to Ably", error);
    }
  }

  /**
   * Persists a message, fans it out to connected WebSocket clients, publishes
   * it to Ably, and queues recipient notifications. Shared by the legacy
   * WebSocket path and `POST /api/chats/:conversationId/messages`.
   */
  async sendMessage({
    userId,
    clientMessageId,
    text,
    type = "message",
    pingId,
    replyToMessageId,
    attachment
  }: SendMessageInput): Promise<SendMessageResult> {
    if ((type === "ping_reply") !== Boolean(pingId)) {
      throw new Error("Ping replies require a ping id");
    }

    const duplicate = this.ctx.storage.sql
      .exec<StoredMessage>(
        `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                attachment_json
         FROM messages WHERE sender_id = ? AND client_message_id = ? LIMIT 1`,
        userId,
        clientMessageId
      )
      .toArray()[0];

    if (duplicate) {
      return {
        message: toPublicMessage(
          duplicate,
          this.readReactions([duplicate.id]).get(duplicate.id) ?? []
        ),
        duplicate: true
      };
    }

    // Snapshot the quoted message so a reply still renders after the original
    // scrolls out of the loaded page. The client prefers the live message when
    // it has it, so edits show up too.
    const replyTarget = replyToMessageId
      ? this.ctx.storage.sql
          .exec<StoredMessage>(
            `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                    edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                    attachment_json
             FROM messages WHERE id = ? LIMIT 1`,
            replyToMessageId
          )
          .toArray()[0]
      : undefined;

    const stored: StoredMessage = {
      id: crypto.randomUUID(),
      sender_id: userId,
      client_message_id: clientMessageId,
      type,
      ping_id: pingId ?? null,
      // The room schema requires a non-empty body. An image-only message is
      // stored as a single space and rendered from the attachment instead.
      body: text.trim().length > 0 ? text : attachment ? " " : text,
      created_at: Date.now(),
      edited_at: null,
      deleted_at: null,
      reply_to_id: replyTarget?.id ?? null,
      reply_to_sender_id: replyTarget?.sender_id ?? null,
      reply_to_body: replyTarget
        ? replyTarget.deleted_at != null
          ? DELETED_MESSAGE_TEXT
          : messagePreviewText(replyTarget)
        : null,
      attachment_json: attachment ? JSON.stringify(attachment) : null
    };
    this.ctx.storage.sql.exec(
      `INSERT INTO messages
         (id, sender_id, client_message_id, type, ping_id, body, created_at,
          reply_to_id, reply_to_sender_id, reply_to_body, attachment_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      stored.id,
      stored.sender_id,
      stored.client_message_id,
      stored.type,
      stored.ping_id,
      stored.body,
      stored.created_at,
      stored.reply_to_id,
      stored.reply_to_sender_id,
      stored.reply_to_body,
      stored.attachment_json
    );

    const conversationId = this.ctx.id.name as string;

    // Drop the Worker-side history cache so the next open sees this message.
    this.ctx.waitUntil(invalidateHistoryCache(this.env, conversationId));

    const message = toPublicMessage(stored);
    // The home list and push notification need a readable preview; an
    // image-only message has an empty text body.
    const previewText = messagePreviewText(stored);
    for (const connectedSocket of this.ctx.getWebSockets()) {
      sendMessageEvent(connectedSocket, message);
    }

    // Ably is fan-out only; a failure must not fail the send because the
    // message is already durably stored and delivered to live sockets.
    this.ctx.waitUntil(
      publishChatMessage(this.env, conversationId, message).catch((error) => {
        console.error("Could not publish chat message to Ably", error);
      })
    );

    try {
      const db = createDb(this.env.DB);

      // Keep the D1 chat-list projection in sync. The DO stays the source of
      // truth; this only mirrors the newest message and per-user unread state
      // so `GET /api/chats` never has to fan out to every conversation.
      await db.batch([
        db
          .update(chatConversationsTable)
          .set({
            last_message_id: stored.id,
            last_message_text: previewText,
            last_message_sender_id: userId,
            last_message_at: stored.created_at,
            summary_synced_at: stored.created_at
          })
          .where(eq(chatConversationsTable.id, conversationId)),
        db
          .update(chatParticipantsTable)
          .set({
            unread_count: sql`${chatParticipantsTable.unread_count} + 1`
          })
          .where(
            and(
              eq(chatParticipantsTable.conversation_id, conversationId),
              ne(chatParticipantsTable.user_id, userId)
            )
          ),
        // Sending implies the sender has seen everything up to this message.
        db
          .update(chatParticipantsTable)
          .set({ unread_count: 0, last_read_at: stored.created_at })
          .where(
            and(
              eq(chatParticipantsTable.conversation_id, conversationId),
              eq(chatParticipantsTable.user_id, userId)
            )
          )
      ]);

      const recipients = await db
        .select({
          userId: chatParticipantsTable.user_id,
          muted: chatParticipantsTable.muted,
          unreadCount: chatParticipantsTable.unread_count
        })
        .from(chatParticipantsTable)
        .where(
          and(
            eq(chatParticipantsTable.conversation_id, conversationId),
            ne(chatParticipantsTable.user_id, userId)
          )
        );

      // Push the new preview to every participant's home list. The sender is
      // included so their own preview and unread reset update without a reload.
      this.ctx.waitUntil(
        publishChatListUpdate(this.env, [
          {
            userId,
            payload: {
              conversationId,
              lastMessage: previewText,
              lastMessageAt: stored.created_at,
              lastMessageSenderId: userId,
              unreadCount: 0
            }
          },
          ...recipients.map((recipient) => ({
            userId: recipient.userId,
            payload: {
              conversationId,
              lastMessage: previewText,
              lastMessageAt: stored.created_at,
              lastMessageSenderId: userId,
              unreadCount: recipient.unreadCount
            }
          }))
        ]).catch((error) => {
          console.error("Could not publish chat list update to Ably", error);
        })
      );

      const notificationRecipients = recipients.filter(
        (recipient) => recipient.muted === 0
      );

      if (notificationRecipients.length) {
        const [sender] = await db
          .select({
            firstName: usersTable.first_name,
            lastName: usersTable.last_name,
            username: usernamesTable.username
          })
          .from(usersTable)
          .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
          .where(eq(usersTable.id, userId))
          .limit(1);
        const senderName =
          `${sender?.firstName ?? ""} ${sender?.lastName ?? ""}`.trim() ||
          sender?.username ||
          "Someone";

        await Promise.all(
          notificationRecipients.map((recipient) =>
            new NotificationService(db, this.env).createNotification({
              type: "message",
              actorId: userId,
              targetUserId: recipient.userId,
              targetConversationId: conversationId,
              title: senderName,
              body:
                recipient.unreadCount > 1
                  ? `${recipient.unreadCount}+ new messages`
                  : previewText,
              data: {
                conversationId,
                seq: stored.created_at
              },
              channels: ["in_app", "push", "email"]
            })
          )
        );
      }
    } catch (error) {
      console.error("Could not update chat summary or notification", error);
    }

    return { message, duplicate: false };
  }

  /**
   * Edits a message the caller owns. The room is the source of truth, so the
   * new body is persisted before it is fanned out to open chats.
   */
  async editMessage({
    userId,
    messageId,
    text
  }: EditMessageInput): Promise<EditMessageResult> {
    const row = this.ctx.storage.sql
      .exec<StoredMessage>(
        `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                attachment_json
         FROM messages WHERE id = ? LIMIT 1`,
        messageId
      )
      .toArray()[0];

    if (!row) return { ok: false, code: "not_found" };
    if (row.sender_id !== userId) return { ok: false, code: "forbidden" };
    if (row.deleted_at != null) return { ok: false, code: "deleted" };

    const editedAt = Date.now();
    this.ctx.storage.sql.exec(
      "UPDATE messages SET body = ?, edited_at = ? WHERE id = ?",
      text,
      editedAt,
      messageId
    );

    const reactions = this.readReactions([messageId]).get(messageId) ?? [];
    const message = toPublicMessage(
      {
        ...row,
        body: text,
        edited_at: editedAt
      },
      reactions
    );
    this.publishMessageMutation("message_updated", message);
    return { ok: true, message };
  }

  /**
   * Deletes a message for everyone. A tombstone is kept so both participants
   * see "This message was deleted" instead of a gap in the conversation.
   */
  async deleteMessage({
    userId,
    messageId
  }: DeleteMessageInput): Promise<DeleteMessageResult> {
    const row = this.ctx.storage.sql
      .exec<StoredMessage>(
        `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                attachment_json
         FROM messages WHERE id = ? LIMIT 1`,
        messageId
      )
      .toArray()[0];

    if (!row) return { ok: false, code: "not_found" };
    if (row.sender_id !== userId) return { ok: false, code: "forbidden" };
    if (row.deleted_at != null) {
      return {
        ok: true,
        message: toPublicMessage(
          row,
          this.readReactions([messageId]).get(messageId) ?? []
        )
      };
    }

    const deletedAt = Date.now();
    this.ctx.storage.sql.exec(
      "UPDATE messages SET deleted_at = ? WHERE id = ?",
      deletedAt,
      messageId
    );

    const message = toPublicMessage(
      { ...row, deleted_at: deletedAt },
      this.readReactions([messageId]).get(messageId) ?? []
    );
    this.publishMessageMutation("message_deleted", message);
    return { ok: true, message };
  }

  /**
   * Adds the reaction if the caller has not used that emoji on the message,
   * otherwise removes it. The full per-emoji summary is broadcast so both
   * participants converge without having to diff a single user's change.
   */
  async toggleReaction({
    userId,
    messageId,
    emoji
  }: ToggleReactionInput): Promise<ToggleReactionResult> {
    const row = this.ctx.storage.sql
      .exec<StoredMessage>(
        `SELECT id, sender_id, client_message_id, type, ping_id, body, created_at,
                edited_at, deleted_at, reply_to_id, reply_to_sender_id, reply_to_body,
                attachment_json
         FROM messages WHERE id = ? LIMIT 1`,
        messageId
      )
      .toArray()[0];

    if (!row) return { ok: false, code: "not_found" };
    if (row.deleted_at != null) return { ok: false, code: "deleted" };

    const existing = this.ctx.storage.sql
      .exec<{ present: number }>(
        `SELECT 1 AS present FROM message_reactions
         WHERE message_id = ? AND user_id = ? AND emoji = ? LIMIT 1`,
        messageId,
        userId,
        emoji
      )
      .toArray()[0];

    if (existing) {
      this.ctx.storage.sql.exec(
        "DELETE FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?",
        messageId,
        userId,
        emoji
      );
    } else {
      this.ctx.storage.sql.exec(
        `INSERT INTO message_reactions (message_id, user_id, emoji, created_at)
         VALUES (?, ?, ?, ?)`,
        messageId,
        userId,
        emoji,
        Date.now()
      );
    }

    const reactions = this.readReactions([messageId]).get(messageId) ?? [];
    this.publishReactionUpdate(messageId, reactions);
    return { ok: true, messageId, reactions };
  }

  /** Fans a reaction change out to live sockets and Ably, and drops history cache. */
  private publishReactionUpdate(
    messageId: string,
    reactions: ChatReaction[]
  ): void {
    const conversationId = this.ctx.id.name as string;

    for (const socket of this.ctx.getWebSockets()) {
      sendEvent(
        socket,
        { type: "message_reactions", messageId, reactions },
        "chat message reactions"
      );
    }

    this.ctx.waitUntil(invalidateHistoryCache(this.env, conversationId));

    this.ctx.waitUntil(
      publishChatMessageReactions(
        this.env,
        conversationId,
        messageId,
        reactions
      ).catch((error) => {
        console.error("Could not publish chat message reactions to Ably", error);
      })
    );
  }

  /** Fans a mutation out to sockets/Ably and refreshes the chat-list summary. */
  private publishMessageMutation(
    type: "message_updated" | "message_deleted",
    message: ChatRoomMessage
  ): void {
    const conversationId = this.ctx.id.name as string;

    for (const socket of this.ctx.getWebSockets()) {
      sendEvent(
        socket,
        { type, message },
        type === "message_updated"
          ? "chat message update"
          : "chat message delete"
      );
    }

    this.ctx.waitUntil(invalidateHistoryCache(this.env, conversationId));

    this.ctx.waitUntil(
      (type === "message_updated"
        ? publishChatMessageUpdated(this.env, conversationId, message)
        : publishChatMessageDeleted(this.env, conversationId, message)
      ).catch((error) => {
        console.error("Could not publish chat message mutation to Ably", error);
      })
    );

    this.ctx.waitUntil(
      this.syncSummaryAfterMutation(conversationId, message).catch((error) => {
        console.error("Could not update chat summary after message mutation", error);
      })
    );
  }

  /**
   * Mirrors an edit/delete into D1 when the changed message is the newest one,
   * then pushes the new preview to both participants' home lists.
   */
  private async syncSummaryAfterMutation(
    conversationId: string,
    message: ChatRoomMessage
  ): Promise<void> {
    const db = createDb(this.env.DB);
    const updated = await db
      .update(chatConversationsTable)
      .set({
        last_message_text: message.text,
        summary_synced_at: Date.now()
      })
      .where(
        and(
          eq(chatConversationsTable.id, conversationId),
          eq(chatConversationsTable.last_message_id, message.id)
        )
      )
      .returning({ id: chatConversationsTable.id });

    if (updated.length === 0) return;

    const participants = await db
      .select({
        userId: chatParticipantsTable.user_id,
        unreadCount: chatParticipantsTable.unread_count
      })
      .from(chatParticipantsTable)
      .where(eq(chatParticipantsTable.conversation_id, conversationId));

    await publishChatListUpdate(
      this.env,
      participants.map((participant) => ({
        userId: participant.userId,
        payload: {
          conversationId,
          lastMessage: message.text,
          lastMessageAt: message.createdAt,
          lastMessageSenderId: message.senderId,
          unreadCount: participant.unreadCount
        }
      }))
    );
  }

  async webSocketMessage(
    socket: WebSocket,
    data: string | ArrayBuffer
  ): Promise<void> {
    const userId = getSocketUserId(socket);
    if (!userId) {
      socket.close(1008, "Invalid socket session");
      return;
    }

    const raw = typeof data === "string" ? data : new TextDecoder().decode(data);
    if (raw.length > 8192) {
      sendError(socket, "message_too_large", "Message payload is too large");
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      sendError(socket, "invalid_json", "Send a valid JSON message");
      return;
    }

    if (!isChatMessage(payload)) {
      if (isTypingEvent(payload)) {
        for (const connectedSocket of this.ctx.getWebSockets()) {
          if (getSocketUserId(connectedSocket) !== userId) {
            sendEvent(
              connectedSocket,
              { type: "typing", userId, isTyping: payload.isTyping },
              "typing update"
            );
          }
        }
        // Old clients publish typing over the socket; new clients listen on
        // Ably. Bridge the event so both generations see it.
        this.ctx.waitUntil(
          publishTypingEvent(
            this.env,
            this.ctx.id.name as string,
            userId,
            payload.isTyping
          ).catch((error) => {
            console.error("Could not publish typing event to Ably", error);
          })
        );
        return;
      }

      sendError(
        socket,
        "invalid_message",
        "Send a message with clientMessageId and text, or a typing event with isTyping"
      );
      return;
    }

    const { message, duplicate } = await this.sendMessage({
      userId,
      clientMessageId: payload.clientMessageId,
      text: payload.text
    });

    if (duplicate) {
      // sendMessage already broadcast new messages; a duplicate is only sent
      // back to the original sender so it can reconcile its optimistic copy.
      sendMessageEvent(socket, message, true);
    }
  }

  async webSocketClose(
    socket: WebSocket,
    code: number,
    reason: string,
    wasClean: boolean
  ): Promise<void> {
    console.info("Chat socket closed", { code, reason, wasClean });
    const userId = getSocketUserId(socket);
    const connectedSockets = this.ctx.getWebSockets();
    if (
      userId &&
      !connectedSockets.some(
        (connectedSocket) =>
          connectedSocket !== socket &&
          getSocketUserId(connectedSocket) === userId
      )
    ) {
      for (const connectedSocket of connectedSockets) {
        if (getSocketUserId(connectedSocket) !== userId) {
          sendEvent(
            connectedSocket,
            { type: "presence", userId, status: "offline" },
            "presence"
          );
          sendEvent(
            connectedSocket,
            { type: "typing", userId, isTyping: false },
            "typing update"
          );
        }
      }
    }

    try {
      if (
        code >= 1000 &&
        code < 5000 &&
        ![1004, 1005, 1006, 1015].includes(code)
      ) {
        socket.close(code, reason);
      } else {
        socket.close();
      }
    } catch (error) {
      console.warn("Could not complete the chat socket close handshake", error);
    }
  }

  async webSocketError(socket: WebSocket, error: unknown): Promise<void> {
    console.error("Chat socket error", error);
    socket.close(1011, "WebSocket error");
  }
}

function isChatMessage(
  value: unknown
): value is { type: "message"; clientMessageId: string; text: string } {
  if (typeof value !== "object" || value === null) return false;
  const message = value as Record<string, unknown>;
  return (
    message.type === "message" &&
    typeof message.clientMessageId === "string" &&
    message.clientMessageId.length > 0 &&
    message.clientMessageId.length <= 64 &&
    typeof message.text === "string" &&
    message.text.trim().length > 0 &&
    message.text.length <= 4000
  );
}

function isTypingEvent(value: unknown): value is {
  type: "typing";
  isTyping: boolean;
} {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  return event.type === "typing" && typeof event.isTyping === "boolean";
}

function getSocketUserId(socket: WebSocket): string | null {
  const attachment = socket.deserializeAttachment() as
    | ChatSocketAttachment
    | null;
  return attachment && typeof attachment.userId === "string"
    ? attachment.userId
    : null;
}

function toPublicMessage(
  row: StoredMessage,
  reactions: ChatReaction[] = []
): ChatRoomMessage {
  const deleted = row.deleted_at != null;
  const attachment = parseAttachment(row.attachment_json);
  const pingId = row.ping_id ?? null;
  return {
    id: row.id,
    senderId: row.sender_id,
    clientMessageId: row.client_message_id,
    type: row.type ?? "message",
    pingId,
    pingThumbnailUrl: pingId
      ? `/api/pings/${encodeURIComponent(pingId)}/thumbnail`
      : null,
    // Older clients do not know about deletedAt, so give them the tombstone
    // text instead of an empty bubble. Image-only messages carry their content
    // in the attachment and have an empty (space-padded) body.
    text: deleted
      ? DELETED_MESSAGE_TEXT
      : attachment && row.body.trim().length === 0
        ? ""
        : row.body,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
    replyTo:
      row.reply_to_id && row.reply_to_sender_id
        ? {
            id: row.reply_to_id,
            senderId: row.reply_to_sender_id,
            text: row.reply_to_body ?? ""
          }
        : null,
    reactions,
    attachment
  };
}

/** Parse the attachment JSON, tolerating rows written before images existed. */
function parseAttachment(json: string | null): ChatMessageAttachment | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.mimeType !== "string"
    ) {
      return null;
    }
    return {
      id: parsed.id,
      mimeType: parsed.mimeType,
      width: typeof parsed.width === "number" ? parsed.width : null,
      height: typeof parsed.height === "number" ? parsed.height : null,
      sizeBytes: typeof parsed.sizeBytes === "number" ? parsed.sizeBytes : 0,
      blurHash: typeof parsed.blurHash === "string" ? parsed.blurHash : null
    };
  } catch {
    return null;
  }
}

/** Human-readable preview for the chat list and notifications. */
function messagePreviewText(row: StoredMessage): string {
  const attachment = parseAttachment(row.attachment_json);
  if (attachment) return row.body.trim().length > 0 ? row.body : "📷 Photo";
  return row.body;
}

function sendMessageEvent(
  socket: WebSocket,
  message: ChatRoomMessage,
  duplicate = false
): void {
  sendEvent(
    socket,
    {
      type: "message",
      message,
      ...(duplicate && { duplicate: true })
    },
    "chat message"
  );
}

function sendError(socket: WebSocket, code: string, message: string): void {
  sendEvent(socket, { type: "error", code, message }, "chat error");
}

function sendEvent(
  socket: WebSocket,
  event: Record<string, unknown>,
  eventName: string
): void {
  try {
    socket.send(JSON.stringify(event));
  } catch (error) {
    console.warn(`Could not deliver ${eventName} to a socket`, error);
    socket.close(1011, "Message delivery failed");
  }
}
