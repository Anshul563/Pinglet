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
