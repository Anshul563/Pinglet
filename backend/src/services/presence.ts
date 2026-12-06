import type { AppEnv } from "../types";
import { getRedis } from "../lib/upstash";

/**
 * Global "is this user using the app?" presence, independent of which chat
 * they have open.
 *
 * Redis holds two keys per user:
 *   presence:online:<id>    heartbeat timestamp, expires after ONLINE_TTL
 *   presence:lastseen:<id>  last heartbeat/offline timestamp, kept for 30 days
 *
 * The short online TTL means a killed app or lost network drops the user to
 * offline automatically; the app also sends an explicit offline event when it
 * is backgrounded or logged out.
 */
export const PRESENCE_ONLINE_TTL_SECONDS = 90;
const PRESENCE_LAST_SEEN_TTL_SECONDS = 30 * 24 * 60 * 60;

export type PresenceSnapshot = {
  online: boolean;
  lastSeenAt: number | null;
};

function redisConfig(env: AppEnv["Bindings"]) {
  return {
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  };
}

function onlineKey(userId: string): string {
  return `presence:online:${userId}`;
}

function lastSeenKey(userId: string): string {
  return `presence:lastseen:${userId}`;
}

export async function markUserOnline(
  env: AppEnv["Bindings"],
  userId: string,
  now = Date.now()
): Promise<void> {
  const redis = getRedis(redisConfig(env));
  if (!redis) return;
  try {
    await Promise.all([
      redis.set(onlineKey(userId), now, {
        ex: PRESENCE_ONLINE_TTL_SECONDS,
      }),
      redis.set(lastSeenKey(userId), now, {
        ex: PRESENCE_LAST_SEEN_TTL_SECONDS,
      }),
    ]);
  } catch (error) {
    console.warn("Could not mark user online", error);
  }
}

export async function markUserOffline(
  env: AppEnv["Bindings"],
  userId: string,
  now = Date.now()
): Promise<void> {
  const redis = getRedis(redisConfig(env));
  if (!redis) return;
  try {
    await Promise.all([
      redis.del(onlineKey(userId)),
      redis.set(lastSeenKey(userId), now, {
        ex: PRESENCE_LAST_SEEN_TTL_SECONDS,
      }),
    ]);
  } catch (error) {
    console.warn("Could not mark user offline", error);
  }
}

/** Snapshot for up to 100 users in one round trip. */
export async function getPresence(
  env: AppEnv["Bindings"],
  userIds: string[]
): Promise<Record<string, PresenceSnapshot>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))].slice(0, 100);
  const snapshot: Record<string, PresenceSnapshot> = {};
  for (const userId of uniqueIds) {
    snapshot[userId] = { online: false, lastSeenAt: null };
  }
  if (uniqueIds.length === 0) return snapshot;

  const redis = getRedis(redisConfig(env));
  if (!redis) return snapshot;

  try {
    const [onlineValues, lastSeenValues] = await Promise.all([
      redis.mget(...uniqueIds.map(onlineKey)),
      redis.mget(...uniqueIds.map(lastSeenKey)),
    ]);

    uniqueIds.forEach((userId, index) => {
      const lastSeenRaw = lastSeenValues[index];
      const lastSeenAt =
        lastSeenRaw === null || lastSeenRaw === undefined
          ? null
          : Number(lastSeenRaw);
      snapshot[userId] = {
        online: onlineValues[index] !== null && onlineValues[index] !== undefined,
        lastSeenAt: Number.isFinite(lastSeenAt) ? lastSeenAt : null,
      };
    });
  } catch (error) {
    console.warn("Could not read presence", error);
  }

  return snapshot;
}
