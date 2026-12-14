import type { AppEnv } from "../types";

/**
 * Ably is used only as the realtime fan-out transport. The Durable Object in
 * `chat-room.ts` remains the durable message store; it publishes every stored
 * message to Ably after it is persisted and notifies recipients.
 *
 * Channel layout per conversation:
 *   chat:<id>          server publish, client subscribe
 *   chat:<id>:typing   client publish + subscribe
 *
 * Clients never receive the API key. They ask the Worker for a short-lived JWT
 * scoped to a single conversation; the JWT is signed with the API key secret.
 */
const ABLY_REST_HOST = "https://main.realtime.ably.net";
export const ABLY_TOKEN_TTL_SECONDS = 60 * 60;

export type ChatReactionPayload = {
  emoji: string;
  userIds: string[];
};

export type ChatMessagePayload = {
  id: string;
  senderId: string;
  clientMessageId: string;
  type?: "message" | "ping_reply";
  pingId?: string | null;
  pingThumbnailUrl?: string | null;
  text: string;
  createdAt: number;
  editedAt?: number | null;
  deletedAt?: number | null;
  replyTo?: {
    id: string;
    senderId: string;
    text: string;
  } | null;
  reactions?: ChatReactionPayload[];
};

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

export function ablyCapability(conversationId: string): Record<string, string[]> {
  return {
    [chatChannelName(conversationId)]: ["subscribe"],
    [typingChannelName(conversationId)]: ["publish", "subscribe"]
  };
}

type AblyKey = {
  keyName: string;
  keySecret: string;
};

function parseAblyApiKey(apiKey: string): AblyKey {
  const separator = apiKey.indexOf(":");
  if (separator <= 0 || separator === apiKey.length - 1) {
    throw new Error("ABLY_API_KEY must be in the form keyName:keySecret");
  }
  return {
    keyName: apiKey.slice(0, separator),
    keySecret: apiKey.slice(separator + 1)
  };
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  // Avoid spreading a large byte array into fromCharCode in one call.
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize)
    );
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export type AblyJwt = {
  token: string;
  /** Unix epoch milliseconds at which the token expires. */
  expiresAt: number;
};

/**
 * Mints an Ably JWT (HS256) scoped to a single conversation for one user.
 * The token is a plain device token: `x-ably-clientId` identifies the user and
 * `x-ably-capability` limits them to subscribing to message events and
 * publishing/subscribing to typing events on that conversation only.
 */
export async function createAblyJwt({
  apiKey,
  clientId,
  conversationId,
  now = Date.now()
}: {
  apiKey: string;
  clientId: string;
  conversationId: string;
  now?: number;
}): Promise<AblyJwt> {
  return signAblyJwt({
    apiKey,
    clientId,
    capability: ablyCapability(conversationId),
    now
  });
}

/**
 * Mints a JWT for the signed-in user's home-list channel. It can only
 * subscribe to `user:<id>`, which carries conversation preview updates.
 */
export async function createAblyUserJwt({
  apiKey,
  clientId,
  now = Date.now()
}: {
  apiKey: string;
  clientId: string;
  now?: number;
}): Promise<AblyJwt> {
  return signAblyJwt({
    apiKey,
    clientId,
    capability: { [userChannelName(clientId)]: ["subscribe"] },
    now
  });
}

async function signAblyJwt({
  apiKey,
  clientId,
  capability,
  now
}: {
  apiKey: string;
  clientId: string;
  capability: Record<string, string[]>;
  now: number;
}): Promise<AblyJwt> {
  const { keyName, keySecret } = parseAblyApiKey(apiKey);
  const issuedAt = Math.floor(now / 1000);
  const expiresAt = issuedAt + ABLY_TOKEN_TTL_SECONDS;

  const header = {
    typ: "JWT",
    alg: "HS256",
    kid: keyName
  };
  const claims = {
    iat: issuedAt,
    exp: expiresAt,
    "x-ably-clientId": clientId,
    "x-ably-capability": JSON.stringify(capability)
  };

  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(claims)
  )}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(keySecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(signingInput)
    )
  );

  return {
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    expiresAt: expiresAt * 1000
  };
}

async function publish(
  apiKey: string,
  channel: string,
  name: string,
  data: unknown,
  id?: string
): Promise<void> {
  const response = await fetch(
    `${ABLY_REST_HOST}/channels/${encodeURI(channel)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(apiKey)}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name,
        data,
        ...(id ? { id } : {})
      })
    }
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Ably publish failed with ${response.status}: ${body.slice(0, 200)}`
    );
  }
}

/**
 * Publishes a stored message to its conversation channel. Uses the message id
 * as the Ably id so retries are idempotent. No-op when Ably is not configured,
 * which keeps the Durable Object WebSocket path usable on its own.
 */
export async function publishChatMessage(
  env: AppEnv["Bindings"],
  conversationId: string,
  message: ChatMessagePayload
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    chatChannelName(conversationId),
    "message",
    message,
    message.id
  );
}

/** Publishes an edited message so both participants' open chats re-render. */
export async function publishChatMessageUpdated(
  env: AppEnv["Bindings"],
  conversationId: string,
  message: ChatMessagePayload
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    chatChannelName(conversationId),
    "message_updated",
    message,
    `${message.id}:updated:${message.editedAt ?? 0}`
  );
}

/** Publishes a deleted-for-everyone tombstone to the conversation channel. */
export async function publishChatMessageDeleted(
  env: AppEnv["Bindings"],
  conversationId: string,
  message: ChatMessagePayload
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    chatChannelName(conversationId),
    "message_deleted",
    message,
    `${message.id}:deleted:${message.deletedAt ?? 0}`
  );
}

/** Publishes the current reaction summary for a message to both participants. */
export async function publishChatMessageReactions(
  env: AppEnv["Bindings"],
  conversationId: string,
  messageId: string,
  reactions: ChatReactionPayload[]
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    chatChannelName(conversationId),
    "message_reactions",
    { messageId, reactions },
    `${messageId}:reactions:${JSON.stringify(reactions)}`
  );
}

/**
 * Publishes a read receipt on the server-authoritative message channel so the
 * other participant can turn their "sent" messages into "seen" in realtime.
 */
export async function publishReadReceipt(
  env: AppEnv["Bindings"],
  conversationId: string,
  receipt: { userId: string; lastReadAt: number }
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    chatChannelName(conversationId),
    "read",
    receipt
  );
}

/**
 * Home-list update published to a user's private channel. Fields are optional
 * so a read receipt can send only the unread change while a new message sends
 * the full preview.
 */
export type ChatListUpdatePayload = {
  conversationId: string;
  lastMessage?: string | null;
  lastMessageAt?: number | null;
  lastMessageSenderId?: string | null;
  unreadCount?: number;
};

/**
 * Tells one or more users that a conversation's summary changed. Each user gets
 * their own copy because the unread count is per participant.
 */
export async function publishChatListUpdate(
  env: AppEnv["Bindings"],
  updates: { userId: string; payload: ChatListUpdatePayload }[]
): Promise<void> {
  if (!env.ABLY_API_KEY || updates.length === 0) return;
  const apiKey = env.ABLY_API_KEY;
  await Promise.all(
    updates.map((update) =>
      publish(
        apiKey,
        userChannelName(update.userId),
        "conversation",
        update.payload
      )
    )
  );
}

/** Publishes a new ping to each recipient's private user channel in bounded batches. */
export async function publishPingNew(
  env: AppEnv["Bindings"],
  recipients: { userId: string; ownerId: string; pingId: string }[]
): Promise<void> {
  const apiKey = env.ABLY_API_KEY;
  if (!apiKey || recipients.length === 0) return;
  const failures: unknown[] = [];
  for (let offset = 0; offset < recipients.length; offset += 20) {
    const batch = recipients.slice(offset, offset + 20);
    const results = await Promise.allSettled(
      batch.map((recipient) =>
        publish(
          apiKey,
          userChannelName(recipient.userId),
          "ping.new",
          { ownerId: recipient.ownerId, pingId: recipient.pingId },
          `ping.new:${recipient.pingId}`
        )
      )
    );
    for (const result of results) {
      if (result.status === "rejected") failures.push(result.reason);
    }
  }
  if (failures.length > 0) {
    throw new Error(`Could not publish ping.new to ${failures.length} recipients`);
  }
}

/** Reactions are realtime-only; ping creation and reactions never send push by default. */
export async function publishPingReaction(
  env: AppEnv["Bindings"],
  ownerId: string,
  payload: { pingId: string; userId: string; emoji: string }
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    userChannelName(ownerId),
    "ping.reaction",
    payload,
    `ping.reaction:${payload.pingId}:${payload.userId}:${payload.emoji}`
  );
}

/** Bridges typing notifications from the legacy WebSocket path to Ably. */
export async function publishTypingEvent(
  env: AppEnv["Bindings"],
  conversationId: string,
  userId: string,
  isTyping: boolean
): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  await publish(
    env.ABLY_API_KEY,
    typingChannelName(conversationId),
    "typing",
    { userId, isTyping }
  );
}
