import { Platform } from "react-native";
import * as SQLite from "expo-sqlite";
import type { ChatAttachment, ChatMessage, ChatReaction } from "@/lib/chat";

/**
 * On-device cache for chat history.
 *
 * The chat screen renders these rows immediately on open (before the network
 * request finishes) and every incoming/sent message is appended here. Only the
 * last 30 days are retained, both to keep the cache bounded and to avoid
 * keeping very old conversations on the device indefinitely.
 */
const DATABASE_NAME = "pinglet-chat-cache.db";
export const MESSAGE_CACHE_RETENTION_DAYS = 30;
export const MESSAGE_CACHE_TTL_MS =
  MESSAGE_CACHE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
/**
 * Cap background history walks so a very busy chat cannot trigger an unbounded
 * number of requests. 100 messages per page, so this covers up to 4,000 recent
 * messages within the 30-day window.
 */
export const MESSAGE_CACHE_MAX_BACKFILL_PAGES = 40;

/** Background retention deletes are cheap housekeeping, not needed per write. */
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
let lastPrunedAt = 0;

function shouldPrune(now: number): boolean {
  return now - lastPrunedAt >= PRUNE_INTERVAL_MS;
}

function markPruned(now: number): void {
  lastPrunedAt = Math.max(lastPrunedAt, now);
}

type CachedMessageRow = {
  id: string;
  sender_id: string;
  client_message_id: string;
  type: string | null;
  ping_id: string | null;
  text: string;
  created_at: number;
  edited_at: number | null;
  deleted_at: number | null;
  reply_to_id: string | null;
  reply_to_sender_id: string | null;
  reply_to_text: string | null;
  reactions_json: string | null;
  attachment_json: string | null;
};

/** Parse a cached attachment, tolerating rows written by older builds. */
function parseAttachment(json: string | null): ChatAttachment | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed.id !== "string") return null;
    return parsed as ChatAttachment;
  } catch {
    return null;
  }
}

/** Parse the cached reaction summary, tolerating rows written by older builds. */
function parseReactions(json: string | null): ChatReaction[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (reaction): reaction is ChatReaction =>
        !!reaction &&
        typeof reaction.emoji === "string" &&
        Array.isArray(reaction.userIds)
    );
  } catch {
    return [];
  }
}

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

// expo-sqlite needs extra web setup (wasm/worker); the app is used on native,
// so skip the cache on web rather than failing chat rendering there.
function isSupported(): boolean {
  return Platform.OS !== "web";
}

async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME)
      .then(async (db) => {
        await db.execAsync(`
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = NORMAL;
          CREATE TABLE IF NOT EXISTS cached_messages (
            conversation_id TEXT NOT NULL,
            id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            client_message_id TEXT NOT NULL,
            type TEXT,
            ping_id TEXT,
            text TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            edited_at INTEGER,
            deleted_at INTEGER,
            reply_to_id TEXT,
            reply_to_sender_id TEXT,
            reply_to_text TEXT,
            reactions_json TEXT,
            attachment_json TEXT,
            PRIMARY KEY (conversation_id, id)
          );
          CREATE INDEX IF NOT EXISTS idx_cached_messages_conversation
            ON cached_messages (conversation_id, created_at);
          CREATE INDEX IF NOT EXISTS idx_cached_messages_created
            ON cached_messages (created_at);
          CREATE TABLE IF NOT EXISTS cached_message_hides (
            conversation_id TEXT NOT NULL,
            message_id TEXT NOT NULL,
            hidden_at INTEGER NOT NULL,
            PRIMARY KEY (conversation_id, message_id)
          );
        `);

        // Cache databases created before message actions existed need the new
        // columns added in place.
        const columns = await db.getAllAsync<{ name: string }>(
          "PRAGMA table_info(cached_messages)"
        );
        const columnNames = new Set(columns.map((column) => column.name));
        if (!columnNames.has("edited_at")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN edited_at INTEGER"
          );
        }
        if (!columnNames.has("deleted_at")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN deleted_at INTEGER"
          );
        }
        if (!columnNames.has("reply_to_id")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN reply_to_id TEXT"
          );
        }
        if (!columnNames.has("reply_to_sender_id")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN reply_to_sender_id TEXT"
          );
        }
        if (!columnNames.has("reply_to_text")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN reply_to_text TEXT"
          );
        }
        if (!columnNames.has("reactions_json")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN reactions_json TEXT"
          );
        }
        if (!columnNames.has("attachment_json")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN attachment_json TEXT"
          );
        }
        if (!columnNames.has("type")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN type TEXT"
          );
        }
        if (!columnNames.has("ping_id")) {
          await db.execAsync(
            "ALTER TABLE cached_messages ADD COLUMN ping_id TEXT"
          );
        }
        return db;
      })
      .catch((error) => {
        databasePromise = null;
        throw error;
      });
  }
  return databasePromise;
}

/**
 * Return the cached messages for a conversation from the last 30 days,
 * oldest first. Expired rows are pruned as a side effect.
 */
export async function loadCachedMessages(
  conversationId: string,
  now = Date.now()
): Promise<ChatMessage[]> {
  if (!isSupported()) return [];
  try {
    const db = await getDatabase();
    const cutoff = now - MESSAGE_CACHE_TTL_MS;
    if (shouldPrune(now)) {
      await db.runAsync(
        "DELETE FROM cached_messages WHERE created_at < ?",
        cutoff
      );
      await db.runAsync(
        "DELETE FROM cached_message_hides WHERE hidden_at < ?",
        cutoff
      );
      markPruned(now);
    }
    const rows = await db.getAllAsync<CachedMessageRow>(
      `SELECT id, sender_id, client_message_id, type, ping_id, text, created_at,
              edited_at, deleted_at,
              reply_to_id, reply_to_sender_id, reply_to_text, reactions_json,
              attachment_json
       FROM cached_messages
       WHERE conversation_id = ? AND created_at >= ?
         AND id NOT IN (
           SELECT message_id FROM cached_message_hides
           WHERE conversation_id = ?
         )
       ORDER BY created_at ASC, id ASC`,
      conversationId,
      cutoff,
      conversationId
    );
    return rows.map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      clientMessageId: row.client_message_id,
      type: row.type === "ping_reply" ? "ping_reply" : "message",
      pingId: row.ping_id,
      text: row.text,
      createdAt: row.created_at,
      editedAt: row.edited_at,
      deletedAt: row.deleted_at,
      replyTo:
        row.reply_to_id && row.reply_to_sender_id
          ? {
              id: row.reply_to_id,
              senderId: row.reply_to_sender_id,
              text: row.reply_to_text ?? "",
            }
          : null,
      reactions: parseReactions(row.reactions_json),
      attachment: parseAttachment(row.attachment_json),
    }));
  } catch (error) {
    console.warn("Could not read cached chat history", error);
    return [];
  }
}

/**
 * Insert or update messages in the cache and drop anything older than 30 days.
 * Upserts make it safe to re-save a page that was already cached.
 */
export async function cacheMessages(
  conversationId: string,
  messages: ChatMessage[],
  now = Date.now()
): Promise<void> {
  if (!isSupported() || messages.length === 0) return;
  try {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      const statement = await txn.prepareAsync(
        `INSERT INTO cached_messages
           (conversation_id, id, sender_id, client_message_id, type, ping_id,
            text, created_at, edited_at, deleted_at,
            reply_to_id, reply_to_sender_id, reply_to_text, reactions_json,
            attachment_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(conversation_id, id) DO UPDATE SET
           sender_id = excluded.sender_id,
           client_message_id = excluded.client_message_id,
           type = excluded.type,
           ping_id = excluded.ping_id,
           text = excluded.text,
           created_at = excluded.created_at,
           edited_at = excluded.edited_at,
           deleted_at = excluded.deleted_at,
           reply_to_id = excluded.reply_to_id,
           reply_to_sender_id = excluded.reply_to_sender_id,
           reply_to_text = excluded.reply_to_text,
           reactions_json = excluded.reactions_json,
           attachment_json = excluded.attachment_json`
      );
      try {
        for (const message of messages) {
          await statement.executeAsync([
            conversationId,
            message.id,
            message.senderId,
            message.clientMessageId,
            message.type ?? "message",
            message.pingId ?? null,
            message.text,
            message.createdAt,
            message.editedAt ?? null,
            message.deletedAt ?? null,
            message.replyTo?.id ?? null,
            message.replyTo?.senderId ?? null,
            message.replyTo?.text ?? null,
            message.reactions?.length
              ? JSON.stringify(message.reactions)
              : null,
            message.attachment ? JSON.stringify(message.attachment) : null,
          ]);
        }
      } finally {
        await statement.finalizeAsync();
      }
      if (shouldPrune(now)) {
        await txn.runAsync(
          "DELETE FROM cached_messages WHERE created_at < ?",
          now - MESSAGE_CACHE_TTL_MS
        );
        markPruned(now);
      }
    });
  } catch (error) {
    console.warn("Could not cache chat history", error);
  }
}

/** Remove one message from the on-device cache ("delete for me"). */
export async function removeCachedMessage(
  conversationId: string,
  messageId: string
): Promise<void> {
  if (!isSupported()) return;
  try {
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      // Remember the hide so a later history refresh cannot bring the message
      // back onto this device.
      await txn.runAsync(
        `INSERT INTO cached_message_hides (conversation_id, message_id, hidden_at)
         VALUES (?, ?, ?)
         ON CONFLICT(conversation_id, message_id) DO UPDATE SET
           hidden_at = excluded.hidden_at`,
        conversationId,
        messageId,
        Date.now()
      );
      await txn.runAsync(
        "DELETE FROM cached_messages WHERE conversation_id = ? AND id = ?",
        conversationId,
        messageId
      );
    });
  } catch (error) {
    console.warn("Could not remove cached chat message", error);
  }
}

/**
 * Undo a local "delete for me" when the server refuses it, so the message is
 * visible again on this device.
 */
export async function restoreCachedMessage(
  conversationId: string,
  messageId: string
): Promise<void> {
  if (!isSupported()) return;
  try {
    const db = await getDatabase();
    await db.runAsync(
      "DELETE FROM cached_message_hides WHERE conversation_id = ? AND message_id = ?",
      conversationId,
      messageId
    );
  } catch (error) {
    console.warn("Could not restore cached chat message", error);
  }
}

/** Remove the cache for one conversation, or every conversation on logout. */
export async function clearCachedMessages(
  conversationId?: string
): Promise<void> {
  if (!isSupported()) return;
  try {
    const db = await getDatabase();
    if (conversationId) {
      await db.runAsync(
        "DELETE FROM cached_messages WHERE conversation_id = ?",
        conversationId
      );
      await db.runAsync(
        "DELETE FROM cached_message_hides WHERE conversation_id = ?",
        conversationId
      );
    } else {
      await db.runAsync("DELETE FROM cached_messages");
      await db.runAsync("DELETE FROM cached_message_hides");
    }
  } catch (error) {
    console.warn("Could not clear cached chat history", error);
  }
}
