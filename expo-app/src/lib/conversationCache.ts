import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";
import type { ChatConversation } from "@/lib/chat";

/**
 * On-device copy of the user's chat list, stored per account.
 *
 * Opening the app paints the last known conversations immediately (like
 * WhatsApp) while the server list refreshes in the background. The server
 * response replaces the cache whenever it succeeds.
 */
const CONVERSATIONS_KEY_PREFIX = "pinglet_cached_conversations_v1";

type ConversationCacheEntry = {
  version: 1;
  cachedAt: number;
  conversations: ChatConversation[];
};

function conversationsKey(userId: string): string {
  return `${CONVERSATIONS_KEY_PREFIX}_${userId}`;
}

function isConversation(value: unknown): value is ChatConversation {
  if (!value || typeof value !== "object") return false;
  const conversation = value as Partial<ChatConversation>;
  const participant = conversation.participant as
    | Partial<ChatConversation["participant"]>
    | undefined;
  return (
    typeof conversation.id === "string" &&
    typeof conversation.createdAt === "number" &&
    !!participant &&
    typeof participant.id === "string" &&
    typeof participant.username === "string"
  );
}

export async function loadCachedConversations(
  userId: string
): Promise<ChatConversation[]> {
  try {
    const raw = await SQLiteStorage.getItemAsync(conversationsKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return [];
    const entry = parsed as Partial<ConversationCacheEntry>;
    if (entry.version !== 1 || !Array.isArray(entry.conversations)) return [];
    return entry.conversations.filter(isConversation);
  } catch {
    return [];
  }
}

export async function cacheConversations(
  userId: string,
  conversations: ChatConversation[]
): Promise<void> {
  try {
    const entry: ConversationCacheEntry = {
      version: 1,
      cachedAt: Date.now(),
      conversations,
    };
    await SQLiteStorage.setItemAsync(
      conversationsKey(userId),
      JSON.stringify(entry)
    );
  } catch {
    // The list still works for this session if the write fails.
  }
}

/** Remove one account's cached list, or every cached list on logout. */
export async function clearCachedConversations(
  userId?: string
): Promise<void> {
  try {
    if (userId) {
      await SQLiteStorage.removeItemAsync(conversationsKey(userId));
      return;
    }
    const keys = await SQLiteStorage.getAllKeysAsync();
    const cachedKeys = keys.filter((key) =>
      key.startsWith(CONVERSATIONS_KEY_PREFIX)
    );
    if (cachedKeys.length > 0) {
      await SQLiteStorage.multiRemove(cachedKeys);
    }
  } catch {
    // Nothing to do: the next successful refresh overwrites the cache.
  }
}

/** Drop one conversation from the cached list without touching the server. */
export async function removeCachedConversation(
  userId: string,
  conversationId: string
): Promise<void> {
  try {
    const conversations = await loadCachedConversations(userId);
    const next = conversations.filter(
      (conversation) => conversation.id !== conversationId
    );
    if (next.length !== conversations.length) {
      await cacheConversations(userId, next);
    }
  } catch {
    // A stale cache entry is harmless; the next refresh corrects it.
  }
}

/**
 * Zero a conversation's unread badge in the cached list so the home screen
 * stays correct even if it is opened offline after reading the chat.
 */
export async function markCachedConversationRead(
  userId: string,
  conversationId: string
): Promise<void> {
  try {
    const conversations = await loadCachedConversations(userId);
    if (conversations.length === 0) return;
    let changed = false;
    const next = conversations.map((conversation) => {
      if (conversation.id !== conversationId) return conversation;
      if ((conversation.unreadCount ?? 0) === 0) return conversation;
      changed = true;
      return { ...conversation, unreadCount: 0 };
    });
    if (changed) {
      await cacheConversations(userId, next);
    }
  } catch {
    // A stale badge is harmless; the next refresh corrects it.
  }
}
