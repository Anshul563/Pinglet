import type { AppEnv } from "../types";
import { getRedis } from "./upstash";

/**
 * Read-through cache for the first page of a conversation's history.
 *
 * The Durable Object's SQLite query is already fast, but every request still
 * pays a Worker -> DO round trip (and a cold start after idle). Caching the
 * latest page in Upstash Redis lets repeat opens skip that hop. New messages
 * invalidate the key, and a short TTL bounds staleness if invalidation fails.
 */
const CACHE_TTL_SECONDS = 60;
// Only the default first page (no cursor) is cached. Other pages are cheap and
// would multiply the keyspace without much benefit.
const CACHEABLE_LIMIT = 100;

export type CachedMessagePage = {
  messages: unknown[];
  nextCursor: string | null;
};

function redisConfig(env: AppEnv["Bindings"]) {
  return {
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  };
}

function historyKey(conversationId: string): string {
  return `chat:history:latest:${conversationId}`;
}

export function isCacheableHistoryRequest(
  limit: number,
  cursor: string | undefined
): boolean {
  return !cursor && limit === CACHEABLE_LIMIT;
}

export async function getCachedHistory(
  env: AppEnv["Bindings"],
  conversationId: string
): Promise<CachedMessagePage | null> {
  const redis = getRedis(redisConfig(env));
  if (!redis) return null;
  try {
    return await redis.get<CachedMessagePage>(historyKey(conversationId));
  } catch (error) {
    console.warn("Could not read cached chat history", error);
    return null;
  }
}

export async function cacheHistory(
  env: AppEnv["Bindings"],
  conversationId: string,
  page: CachedMessagePage
): Promise<void> {
  const redis = getRedis(redisConfig(env));
  if (!redis) return;
  try {
    await redis.set(historyKey(conversationId), page, {
      ex: CACHE_TTL_SECONDS,
    });
  } catch (error) {
    console.warn("Could not cache chat history", error);
  }
}

/** Called by the chat room after a message is stored. */
export async function invalidateHistoryCache(
  env: AppEnv["Bindings"],
  conversationId: string
): Promise<void> {
  const redis = getRedis(redisConfig(env));
  if (!redis) return;
  try {
    await redis.del(historyKey(conversationId));
  } catch (error) {
    console.warn("Could not invalidate cached chat history", error);
  }
}
