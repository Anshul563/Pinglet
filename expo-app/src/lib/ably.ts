import { createClient } from "@ably/pubsub-device";
import { apiRequest } from "@/lib/api";

/**
 * Ably channel names, mirrored in `backend/src/lib/ably.ts`.
 *
 * Message events are published by the backend only; clients subscribe.
 * Typing events are client-published on a separate channel so the message
 * channel can stay server-authoritative.
 */
export function chatChannelName(conversationId: string): string {
  return `chat:${conversationId}`;
}

/** Per-user channel for home-list updates (new message previews, unread). */
export function userChannelName(userId: string): string {
  return `user:${userId}`;
}

export function typingChannelName(conversationId: string): string {
  return `chat:${conversationId}:typing`;
}

export type AblyToken = {
  token: string;
  expiresAt: number;
};

/**
 * Fetches a conversation-scoped Ably JWT using the app's own access token.
 * Returns null when the backend has no Ably key configured (503) or the
 * request fails, which lets the chat screen fall back to the legacy socket.
 */
export async function getAblyToken(
  conversationId: string
): Promise<string | null> {
  const result = await apiRequest<AblyToken>(
    "GET",
    `/api/ably/token?conversationId=${encodeURIComponent(conversationId)}`,
    undefined,
    { authenticated: true }
  );
  return result.success && result.data?.token ? result.data.token : null;
}

/**
 * Token prefetching makes a chat connect sooner: the home list starts the
 * token request the moment a row is tapped, so the chat screen can open the
 * realtime connection without waiting for its own network round-trip.
 */
const TOKEN_PREFETCH_TTL_MS = 60_000;
const tokenPrefetch = new Map<
  string,
  { promise: Promise<string | null>; createdAt: number }
>();

/** Start (or reuse) a token request for a conversation that is being opened. */
export function prefetchAblyToken(conversationId: string): void {
  const existing = tokenPrefetch.get(conversationId);
  if (existing && Date.now() - existing.createdAt < TOKEN_PREFETCH_TTL_MS) {
    return;
  }
  tokenPrefetch.set(conversationId, {
    promise: getAblyToken(conversationId),
    createdAt: Date.now(),
  });
}

/**
 * Consume a prefetched token if one is available, otherwise fetch it now.
 * The in-flight promise is shared, so tapping a chat never fires two token
 * requests.
 */
export function consumeAblyToken(
  conversationId: string
): Promise<string | null> {
  const pending = tokenPrefetch.get(conversationId);
  tokenPrefetch.delete(conversationId);
  return pending ? pending.promise : getAblyToken(conversationId);
}

/**
 * Creates a device client authenticated with a per-conversation JWT. The SDK
 * calls `authCallback` again before the token expires, so long-lived chat
 * screens keep working without exposing the API key.
 */
export function createChatAblyClient(
  conversationId: string,
  initialToken?: string
) {
  let nextToken = initialToken;

  return createClient({
    authCallback: (_tokenParams, callback) => {
      if (nextToken) {
        const token = nextToken;
        nextToken = undefined;
        callback(null, token);
        return;
      }

      void getAblyToken(conversationId)
        .then((token) => {
          if (!token) {
            callback("Could not obtain an Ably token", null);
            return;
          }
          callback(null, token);
        })
        .catch((error: unknown) => {
          callback(
            error instanceof Error
              ? error.message
              : "Could not obtain an Ably token",
            null
          );
        });
    },
  });
}

export type ChatAblyClient = ReturnType<typeof createChatAblyClient>;

/**
 * Fetches an Ably JWT scoped to the signed-in user's home-list channel.
 * Returns null when realtime updates are unavailable so the home screen can
 * fall back to polling.
 */
export async function getAblyUserToken(): Promise<string | null> {
  const result = await apiRequest<AblyToken>(
    "GET",
    "/api/ably/user-token",
    undefined,
    { authenticated: true }
  );
  return result.success && result.data?.token ? result.data.token : null;
}

/**
 * Creates a device client that can only subscribe to the user's own
 * `user:<id>` channel, which carries chat-list preview updates.
 */
export function createUserAblyClient(initialToken?: string) {
  let nextToken = initialToken;

  return createClient({
    authCallback: (_tokenParams, callback) => {
      if (nextToken) {
        const token = nextToken;
        nextToken = undefined;
        callback(null, token);
        return;
      }

      void getAblyUserToken()
        .then((token) => {
          if (!token) {
            callback("Could not obtain an Ably user token", null);
            return;
          }
          callback(null, token);
        })
        .catch((error: unknown) => {
          callback(
            error instanceof Error
              ? error.message
              : "Could not obtain an Ably user token",
            null
          );
        });
    },
  });
}

export type UserAblyClient = ReturnType<typeof createUserAblyClient>;
