import { apiRequest } from "@/lib/api";

export type FriendshipStatus =
  | "none"
  | "friends"
  | "request_sent"
  | "request_received";

export interface ChatUser {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  online?: boolean;
  lastSeenAt?: number | null;
  /** Relationship state returned by user search. */
  friendshipStatus?: FriendshipStatus;
  /** Pending incoming request id, so search can accept it in place. */
  friendRequestId?: string | null;
}

export interface ChatConversation {
  id: string;
  createdAt: number;
  participant: ChatUser;
  peerLastReadAt?: number | null;
  muted?: boolean;
  /** Newest message preview, mirrored from the Durable Object by the API. */
  lastMessage?: string | null;
  lastMessageAt?: number | null;
  lastMessageSenderId?: string | null;
  /** Unread messages for the signed-in user in this conversation. */
  unreadCount?: number;
}

export interface ChatReplyPreview {
  id: string;
  senderId: string;
  text: string;
}

export interface ChatReaction {
  emoji: string;
  /** Ids of the participants who reacted with this emoji. */
  userIds: string[];
}

export interface ChatAttachment {
  id: string;
  mimeType: string;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number;
  /** BlurHash placeholder rendered while the image is still loading. */
  blurHash?: string | null;
  /** Server has dropped the file after the recipient viewed it. */
  deleted?: boolean;
  /** Device-local copy used to render without hitting the network. */
  localUri?: string | null;
  /** Whether this device already copied the image into Pinglet Images. */
  savedToGallery?: boolean;
  /** The download failed and this device no longer has a usable copy. */
  unavailable?: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  clientMessageId: string;
  type?: "message" | "ping_reply";
  pingId?: string | null;
  pingThumbnailUrl?: string | null;
  text: string;
  createdAt: number;
  /** Set when the sender edited the message. */
  editedAt?: number | null;
  /** Set when the message was deleted for everyone; text is a tombstone. */
  deletedAt?: number | null;
  /** Quoted message this one replies to, with a snapshot of its text. */
  replyTo?: ChatReplyPreview | null;
  /** Reaction groups for this message, one entry per emoji. */
  reactions?: ChatReaction[];
  /** Image attached to this message, if any. */
  attachment?: ChatAttachment | null;
}

export async function getConversations(): Promise<ChatConversation[] | null> {
  const result = await apiRequest<ChatConversation[]>(
    "GET",
    "/api/chats",
    undefined,
    { authenticated: true }
  );
  // `null` means the request failed, so callers can keep the cached list
  // instead of mistaking a network error for "no chats".
  if (!result.success || !result.data) return null;
  return result.data;
}

export async function getConversation(
  conversationId: string
): Promise<ChatConversation | null> {
  const result = await apiRequest<ChatConversation>(
    "GET",
    `/api/chats/${encodeURIComponent(conversationId)}`,
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}

export async function openDirectChat(username: string): Promise<ChatConversation | null> {
  const result = await apiRequest<ChatConversation>("POST", "/api/chats/direct", { username }, { authenticated: true });
  if (!result.success || !result.data) return null;
  return result.data;
}

/**
 * Merge message lists by id and return them oldest-first. Later lists win, so
 * pass cached messages first and fresh server data last.
 */
export function mergeMessages(...groups: ChatMessage[][]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const group of groups) {
    for (const message of group) {
      const previous = byId.get(message.id);
      byId.set(message.id, mergeLocalAttachment(previous, message));
    }
  }
  return [...byId.values()].sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)
  );
}

/**
 * The server never knows about device-local copies of an image. When a fresh
 * server page replaces a cached message, keep the local URI and gallery flag
 * so the picture keeps rendering after R2 has dropped it.
 */
export function mergeLocalAttachment(
  previous: ChatMessage | undefined,
  incoming: ChatMessage
): ChatMessage {
  if (!incoming.attachment || !previous?.attachment) return incoming;
  if (incoming.attachment.localUri) return incoming;
  if (
    !previous.attachment.localUri &&
    previous.attachment.savedToGallery === undefined
  ) {
    return incoming;
  }
  return {
    ...incoming,
    attachment: {
      ...incoming.attachment,
      localUri: previous.attachment.localUri ?? null,
      savedToGallery: previous.attachment.savedToGallery,
      deleted: previous.attachment.deleted
    }
  };
}

export async function getMessages(
  conversationId: string,
  limit = 100,
  before?: string
): Promise<{ messages: ChatMessage[]; nextCursor: string | null }> {
  const cursor = before ? `&before=${encodeURIComponent(before)}` : "";
  const result = await apiRequest<{ messages: ChatMessage[]; nextCursor: string | null }>(
    "GET",
    `/api/chats/${encodeURIComponent(conversationId)}/messages?limit=${limit}${cursor}`,
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return { messages: [], nextCursor: null };
  return result.data;
}

export async function sendChatMessage(
  conversationId: string,
  message: {
    clientMessageId: string;
    text?: string;
    attachmentId?: string;
    replyToMessageId?: string;
  }
): Promise<ChatMessage | null> {
  const result = await apiRequest<ChatMessage>(
    "POST",
    `/api/chats/${encodeURIComponent(conversationId)}/messages`,
    message,
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}

export async function editChatMessage(
  conversationId: string,
  messageId: string,
  text: string
): Promise<ChatMessage | null> {
  const result = await apiRequest<ChatMessage>(
    "PATCH",
    `/api/chats/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
    { text },
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}

/**
 * Deletes a message. `me` hides it only for this user; `everyone` replaces it
 * with a tombstone for both participants.
 */
export async function deleteChatMessage(
  conversationId: string,
  messageId: string,
  scope: "me" | "everyone"
): Promise<boolean> {
  const result = await apiRequest(
    "DELETE",
    `/api/chats/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
      messageId
    )}?scope=${scope}`,
    undefined,
    { authenticated: true }
  );
  return !!result.success;
}

/**
 * Toggles one emoji reaction for the signed-in user. The server returns the
 * complete reaction summary so the caller can reconcile without diffing.
 */
export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string
): Promise<ChatReaction[] | null> {
  const result = await apiRequest<{
    messageId: string;
    reactions: ChatReaction[];
  }>(
    "POST",
    `/api/chats/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
      messageId
    )}/reactions`,
    { emoji },
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data.reactions;
}

/** Clear this user's unread counter for a conversation. */
export async function markConversationRead(
  conversationId: string
): Promise<boolean> {
  const result = await apiRequest(
    "POST",
    `/api/chats/${encodeURIComponent(conversationId)}/read`,
    {},
    { authenticated: true }
  );
  return !!result.success;
}

export async function setConversationMuted(
  conversationId: string,
  muted: boolean
): Promise<boolean | null> {
  const result = await apiRequest<{ muted: boolean }>(
    "POST",
    `/api/chats/${encodeURIComponent(conversationId)}/mute`,
    { muted },
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data.muted;
}

export async function searchUsers(
  query: string,
  signal?: AbortSignal
): Promise<ChatUser[]> {
  if (query.trim().length < 3) return [];
  const result = await apiRequest<ChatUser[]>(
    "GET",
    `/api/usernames/search?q=${encodeURIComponent(query)}`,
    undefined,
    { authenticated: true, signal }
  );
  if (!result.success || !result.data) return [];
  return result.data;
}

export function createWebSocket(conversationId: string, token: string): WebSocket {
  const url = `wss://backend.anshulshakya18168.workers.dev/api/chats/${encodeURIComponent(conversationId)}/ws`;
  // React Native's WebSocket takes the subprotocol list as the second argument
  // and connection options (including headers) as the third. Passing the
  // options object second silently drops the Authorization header, which makes
  // the server reject the handshake.
  const Socket = WebSocket as unknown as new (
    url: string,
    protocols?: string | string[],
    options?: { headers?: Record<string, string> }
  ) => WebSocket;
  return new Socket(url, undefined, {
    headers: { Authorization: `Bearer ${token}` },
  });
}