import { Redis } from "@upstash/redis";
import { Client as QStashClient, Receiver } from "@upstash/qstash";

export type UpstashConfig = {
  url: string;
  token: string;
};

/**
 * Lazily-initialized Upstash Redis client.
 *
 * Upstash Redis is an HTTP (REST) Redis, so it works from Cloudflare Workers
 * without any TCP socket permission. It is used for the parts of the
 * notification system that need sub-millisecond reads or cross-request state:
 *   - unseen notification counters
 *   - recent-notification feed (sorted set)
 *   - per-user notification preferences cache
 *   - per-user/per-type rate-limit counters
 *   - device / push-token registry
 *   - idempotency keys for retried deliveries
 *
 * If UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not configured the
 * client degrades gracefully: reads return null, writes are no-ops. The Worker
 * never crashes because Redis is missing.
 */
let redisClient: Redis | null = null;

export function getRedis(
  config?: UpstashConfig | null
): Redis | null {
  if (redisClient) return redisClient;

  const url = config?.url ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = config?.token ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    console.warn(
      "Upstash Redis not configured (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN). " +
        "Notification counters and rate limits will degrade to no-ops."
    );
    return null;
  }

  redisClient = new Redis({ url, token });
  return redisClient;
}

export function resetRedisForTests(): void {
  redisClient = null;
}

/**
 * Lazily-initialized QStash client.
 *
 * QStash provides reliable, retried, delayable HTTP delivery. We use it for:
 *   - fan-out delivery of notifications to external channels (email via Resend,
 *     push, SMS, client webhooks)
 *   - scheduled reminders ("notify me again in 24h if unread")
 *   - dead-letter handling for failed deliveries
 *
 * The Worker exposes `/api/notifications/qstash/deliver` as the QStash
 * callback endpoint. QStash retries that endpoint until it succeeds or the
 * message expires.
 */
let qstashClient: QStashClient | null = null;

export function getQStash(config?: {
  url?: string;
  token?: string;
}): QStashClient | null {
  if (qstashClient) return qstashClient;

  const url = config?.url ?? process.env.QSTASH_URL;
  const token = config?.token ?? process.env.QSTASH_TOKEN;

  if (!url || !token) {
    console.warn(
      "QStash not configured (QSTASH_URL / QSTASH_TOKEN). Notification " +
        "delivery will be in-app only until credentials are provided."
    );
    return null;
  }

  qstashClient = new QStashClient({
    baseUrl: url,
    token
  });
  return qstashClient;
}

let qstashReceiver: Receiver | null = null;

export function getQStashReceiver(config?: {
  currentSigningKey?: string;
  nextSigningKey?: string;
}): Receiver | null {
  if (qstashReceiver) return qstashReceiver;

  const current =
    config?.currentSigningKey ?? process.env.QSTASH_CURRENT_SIGNING_KEY;
  const next = config?.nextSigningKey ?? process.env.QSTASH_NEXT_SIGNING_KEY;

  if (!current && !next) {
    console.warn(
      "QStash signing keys not configured (QSTASH_CURRENT_SIGNING_KEY / " +
        "QSTASH_NEXT_SIGNING_KEY). Callback signature verification is disabled."
    );
    return null;
  }

  qstashReceiver = new Receiver({ currentSigningKey: current ?? undefined, nextSigningKey: next ?? undefined });
  return qstashReceiver;
}

export function resetQStashForTests(): void {
  qstashClient = null;
  qstashReceiver = null;
}
