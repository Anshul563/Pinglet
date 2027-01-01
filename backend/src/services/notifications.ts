import {
  and,
  desc,
  eq,
  ne,
  not,
  sql
} from "drizzle-orm";
import {
  notificationPreferencesTable,
  notificationRecipientsTable,
  notificationsTable,
  usersTable
} from "../db/schema";
import type { AppDb } from "../db";
import type { AppEnv } from "../types";
import {
  getQStash,
  getRedis,
  resetQStashForTests,
  resetRedisForTests
} from "../lib/upstash";

export type NotificationType =
  | "mention"
  | "message"
  | "reaction"
  | "follow"
  | "system"
  | "reminder"
  | "invite";

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export type NotificationChannel = "in_app" | "push" | "email" | "sms";

export type NotificationPreferenceKey =
  | "in_app"
  | "push"
  | "email"
  | "sms"
  | "mention"
  | "message"
  | "reaction"
  | "follow"
  | "system"
  | "reminder"
  | "invite";

export type ResolvedNotificationPreferences = Record<
  NotificationPreferenceKey,
  boolean
>;

export const DEFAULT_NOTIFICATION_PREFERENCES: ResolvedNotificationPreferences =
  {
    in_app: true,
    push: true,
    email: false,
    sms: false,
    mention: true,
    message: true,
    reaction: true,
    follow: true,
    system: true,
    reminder: true,
    invite: true
  };

/**
 * Normalise a preference row (D1 stores 0/1, Redis caches booleans) into a
 * complete boolean map. Missing rows use the same defaults as the schema:
 * email and SMS are opt-in, everything else is enabled.
 */
export function resolveNotificationPreferences(
  raw?: Record<string, unknown> | null
): ResolvedNotificationPreferences {
  const resolved: ResolvedNotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES
  };
  if (!raw) return resolved;
  for (const key of Object.keys(
    DEFAULT_NOTIFICATION_PREFERENCES
  ) as NotificationPreferenceKey[]) {
    const value = raw[key];
    if (typeof value === "boolean") {
      resolved[key] = value;
    } else if (typeof value === "number") {
      resolved[key] = value === 1;
    }
  }
  return resolved;
}

export type NewNotification = {
  type: NotificationType;
  title: string;
  body?: string;
  actorId?: string;
  targetUserId?: string;        // single direct recipient
  targetUserIds?: string[];     // fan-out recipients
  targetConversationId?: string;
  data?: Record<string, unknown>;
  priority?: NotificationPriority;
  channels?: NotificationChannel[];
  ttlMs?: number;               // expires after this many ms
};

export type NotificationRow = {
  id: string;
  type: string;
  actorId: string | null;
  targetConversationId: string | null;
  title: string;
  body: string | null;
  data: string;
  priority: string;
  createdAt: number;
  expiresAt: number | null;
  readAt: number | null;
  deliveredChannels: string[];
};

const DELIVERED_CHANNELS_DEFAULT = "[]";

function redisConfig(env: AppEnv["Bindings"]) {
  return {
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN
  };
}

function qstashConfig(env: AppEnv["Bindings"]) {
  return {
    url: env.QSTASH_URL,
    token: env.QSTASH_TOKEN
  };
}

function toRow(
  n: {
    id: string;
    type: string;
    actor_id: string | null;
    target_conversation_id: string | null;
    title: string;
    body: string | null;
    data: string;
    priority: string;
    created_at: number;
    expires_at: number | null;
  },
  recipient: {
    read_at: number | null;
    delivered_channels: string;
  } | null
): NotificationRow {
  return {
    id: n.id,
    type: n.type,
    actorId: n.actor_id,
    targetConversationId: n.target_conversation_id,
    title: n.title,
    body: n.body,
    data: n.data,
    priority: n.priority,
    createdAt: n.created_at,
    expiresAt: n.expires_at,
    readAt: recipient?.read_at ?? null,
    deliveredChannels: recipient?.delivered_channels
      ? JSON.parse(recipient.delivered_channels)
      : []
  };
}

/**
 * NotificationService
 *
 * Writes the durable record to D1 and keeps fast, per-user state in Upstash
 * Redis (unseen counters, recent feed, preferences cache). When Upstash is not
 * configured every Redis call is a no-op and the service still works purely
 * off D1.
 */
export class NotificationService {
  private db: AppDb;
  private env: AppEnv["Bindings"];

  constructor(db: AppDb, env: AppEnv["Bindings"]) {
    this.db = db;
    this.env = env;
  }

  /* ========================================================================
   * Create
   * ======================================================================== */

  async createNotification(input: NewNotification): Promise<string> {
    const now = Date.now();
    const expiresAt = input.ttlMs ? now + input.ttlMs : null;

    const [notification] = await this.db
      .insert(notificationsTable)
      .values({
        id: crypto.randomUUID(),
        type: input.type,
        actor_id: input.actorId ?? null,
        target_conversation_id: input.targetConversationId ?? null,
        title: input.title,
        body: input.body ?? null,
        data: JSON.stringify(input.data ?? {}),
        priority: input.priority ?? "normal",
        created_at: now,
        expires_at: expiresAt
      })
      .returning({ id: notificationsTable.id });

    if (!notification) {
      throw new Error("Notification insert returned no row");
    }

    const recipients = this.resolveRecipients(input);
    const channels: NotificationChannel[] = Array.from(
      new Set<NotificationChannel>(input.channels ?? ["in_app"])
    );

    // Fan-out: one recipient row per user, inserted in a single batch.
    if (recipients.length) {
      await this.db.insert(notificationRecipientsTable).values(
        recipients.map((userId) => ({
          notification_id: notification.id,
          user_id: userId,
          delivered_channels: DELIVERED_CHANNELS_DEFAULT,
          created_at: now
        }))
      );
    }

    // Update fast Redis state and enqueue QStash deliveries concurrently.
    // Both are best-effort side effects after the durable D1 write, so running
    // them in parallel cuts response latency without changing failure rules.
    const deliveryTask = this.publishDeliveries(
      notification.id,
      recipients,
      channels
    );
    const redisTask = Promise.all(
      recipients.map(async (userId) => {
        try {
          await this.recordInRedis(
            userId,
            notification.id,
            now,
            channels,
            input.type
          );
        } catch (error) {
          console.error("Could not update notification Redis state", error);
        }
      })
    );
    const [deliveryResult] = await Promise.allSettled([
      deliveryTask,
      redisTask,
    ]);
    if (deliveryResult.status === "rejected") {
      console.error(
        "Could not publish notification deliveries",
        deliveryResult.reason
      );
    }

    return notification.id;
  }

  /**
   * Resolve the recipient list. A notification is either addressed to one user
   * or fanned out to many. Empty list => no recipient rows (callers should
   * supply targetUserIds for fan-out).
   */
  private resolveRecipients(input: NewNotification): string[] {
    if (input.targetUserIds?.length) {
      return [...new Set(input.targetUserIds)];
    }
    if (input.targetUserId) {
      return [input.targetUserId];
    }
    return [];
  }

  private async recordInRedis(
    userId: string,
    notificationId: string,
    createdAt: number,
    channels: NotificationChannel[],
    type: NotificationType
  ): Promise<void> {
    const redis = getRedis(redisConfig(this.env));
    if (!redis) return;

    const unseenKey = `notif:unseen:${userId}`;
    const feedKey = `notif:feed:${userId}`;
    const pipeline = redis.pipeline();
    // Chat messages have their own unread badge on the conversation row, so
    // they must not raise the notification-bell count.
    if (type !== "message") {
      pipeline.incr(unseenKey);
    }
    pipeline.zadd(feedKey, { score: createdAt, member: notificationId });
    pipeline.zremrangebyrank(feedKey, 0, -101); // keep only latest 100
    pipeline.expire(unseenKey, 60 * 60 * 24 * 35); // 35 days
    pipeline.expire(feedKey, 60 * 60 * 24 * 35);
    await pipeline.exec();
  }

  /* ========================================================================
   * Read / list
   * ======================================================================== */

  async listNotifications(
    userId: string,
    { limit = 50, cursor }: { limit?: number; cursor?: string }
  ): Promise<{ items: NotificationRow[]; nextCursor: string | null }> {
    const now = Date.now();

    const rows = await this.db
      .select({
        id: notificationsTable.id,
        type: notificationsTable.type,
        actor_id: notificationsTable.actor_id,
        target_conversation_id: notificationsTable.target_conversation_id,
        title: notificationsTable.title,
        body: notificationsTable.body,
        data: notificationsTable.data,
        priority: notificationsTable.priority,
        created_at: notificationsTable.created_at,
        expires_at: notificationsTable.expires_at,
        read_at: notificationRecipientsTable.read_at,
        delivered_channels: notificationRecipientsTable.delivered_channels
      })
      .from(notificationsTable)
      .innerJoin(
        notificationRecipientsTable,
        eq(notificationRecipientsTable.notification_id, notificationsTable.id)
      )
      .where(
        and(
          eq(notificationRecipientsTable.user_id, userId),
          sql`${notificationsTable.expires_at} IS NULL OR ${notificationsTable.expires_at} > ${now}`
        )
      )
      .orderBy(desc(notificationsTable.created_at))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map((r) => toRow(r, r));

    let nextCursor: string | null = null;
    if (hasMore) {
      const last = items[items.length - 1];
      nextCursor = `${last.createdAt}:${last.id}`;
    }

    return { items, nextCursor };
  }

  async getUnseenCount(userId: string): Promise<number> {
    // Chat messages already show their own unread badge on the conversation
    // row, so they must not also raise the notification bell. Count the
    // remaining unread notifications directly in D1; doing so also corrects
    // any counter that was inflated by message notifications before.
    const now = Date.now();
    const [row] = await this.db
      .select({ count: sql`count(*)`.as("count") })
      .from(notificationRecipientsTable)
      .innerJoin(
        notificationsTable,
        eq(notificationsTable.id, notificationRecipientsTable.notification_id)
      )
      .where(
        and(
          eq(notificationRecipientsTable.user_id, userId),
          sql`${notificationRecipientsTable.read_at} IS NULL`,
          ne(notificationsTable.type, "message"),
          sql`${notificationsTable.expires_at} IS NULL OR ${notificationsTable.expires_at} > ${now}`
        )
      );
    return Number(row?.count ?? 0);
  }

  async markRead(userId: string, notificationId: string): Promise<boolean> {
    const now = Date.now();
    const [updated] = await this.db
      .update(notificationRecipientsTable)
      .set({ read_at: now })
      .where(
        and(
          eq(notificationRecipientsTable.user_id, userId),
          eq(notificationRecipientsTable.notification_id, notificationId),
          sql`${notificationRecipientsTable.read_at} IS NULL`
        )
      )
      .returning({ notification_id: notificationRecipientsTable.notification_id });

    if (updated) {
      const redis = getRedis(redisConfig(this.env));
      if (redis) {
        // Only non-message notifications contribute to the bell counter.
        const [notification] = await this.db
          .select({ type: notificationsTable.type })
          .from(notificationsTable)
          .where(eq(notificationsTable.id, notificationId))
          .limit(1);
        if (notification?.type !== "message") {
          const current = await redis.decr(`notif:unseen:${userId}`);
          if (Number(current) < 0) {
            await redis.set(`notif:unseen:${userId}`, 0);
          }
        }
      }
      return true;
    }
    return false;
  }

  async markAllRead(userId: string): Promise<number> {
    const now = Date.now();
    const result = await this.db
      .update(notificationRecipientsTable)
      .set({ read_at: now })
      .where(
        and(
          eq(notificationRecipientsTable.user_id, userId),
          sql`${notificationRecipientsTable.read_at} IS NULL`
        )
      );
    const changed = result.meta?.changes ?? 0;

    const redis = getRedis(redisConfig(this.env));
    if (redis) {
      await redis.set(`notif:unseen:${userId}`, 0);
    }
    return changed;
  }

  /* ========================================================================
   * Preferences
   * ======================================================================== */

  async getPreferences(userId: string) {
    const redis = getRedis(redisConfig(this.env));
    if (redis) {
      const cached = await redis.get(`notif:pref:${userId}`);
      if (cached) {
        try {
          return JSON.parse(cached as string);
        } catch {
          // fall through to D1
        }
      }
    }

    const [row] = await this.db
      .select()
      .from(notificationPreferencesTable)
      .where(eq(notificationPreferencesTable.user_id, userId))
      .limit(1);
    return row ?? null;
  }

  async updatePreferences(
    userId: string,
    prefs: {
      in_app?: boolean;
      push?: boolean;
      email?: boolean;
      sms?: boolean;
      mention?: boolean;
      message?: boolean;
      reaction?: boolean;
      follow?: boolean;
      system?: boolean;
      reminder?: boolean;
    }
  ) {
    const now = Date.now();
    const existing = await this.getPreferences(userId);

    const defaults: Record<string, boolean> = {
      in_app: true,
      push: true,
      email: false,
      sms: false,
      mention: true,
      message: true,
      reaction: true,
      follow: true,
      system: true,
      reminder: true
    };
    const merged: Record<string, boolean> = { ...defaults };
    if (existing) {
      const row = existing as Record<string, unknown>;
      for (const key of Object.keys(defaults)) {
        const v = row[key];
        if (typeof v === "number") merged[key] = v === 1;
      }
    }
    for (const key of Object.keys(prefs) as Array<keyof typeof prefs>) {
      if (prefs[key] !== undefined) merged[key] = prefs[key]!;
    }

    const toInt = (value: boolean) => (value ? 1 : 0);
    const stored = {
      user_id: userId,
      in_app: toInt(merged.in_app),
      push: toInt(merged.push),
      email: toInt(merged.email),
      sms: toInt(merged.sms),
      mention: toInt(merged.mention),
      message: toInt(merged.message),
      reaction: toInt(merged.reaction),
      follow: toInt(merged.follow),
      system: toInt(merged.system),
      reminder: toInt(merged.reminder),
      updated_at: now
    };

    if (existing) {
      await this.db
        .update(notificationPreferencesTable)
        .set(stored)
        .where(eq(notificationPreferencesTable.user_id, userId));
    } else {
      await this.db.insert(notificationPreferencesTable).values(stored);
    }

    const redis = getRedis(redisConfig(this.env));
    if (redis) {
      await redis.set(`notif:pref:${userId}`, JSON.stringify(merged), {
        ex: 60 * 60 * 24 * 7
      });
    }

    return this.getPreferences(userId);
  }

  /* ========================================================================
   * QStash reliable delivery
   * ======================================================================== */

  /**
   * Publish a delivery job to QStash for each (recipient, channel). QStash
   * retries the callback until it succeeds, so a transient Brevo/push failure
   * never loses a notification. The callback verifies the QStash signature and
   * performs the actual channel send.
   */
  private async publishDeliveries(
    notificationId: string,
    recipients: string[],
    channels: NotificationChannel[]
  ): Promise<void> {
    if (channels.every((channel) => channel === "in_app")) return;

    const qstash = getQStash(qstashConfig(this.env));
    if (!qstash) {
      throw new Error(
        "Cannot deliver external notification channels: QStash is not configured"
      );
    }

    const callbackUrl = this.env.QSTASH_CALLBACK_URL;
    if (!callbackUrl) {
      throw new Error(
        "QSTASH_CALLBACK_URL is not set; cannot deliver external notification channels"
      );
    }

    const deliveryUrl = new URL(
      "/api/notifications/qstash/deliver",
      callbackUrl
    ).toString();

    await Promise.all(
      recipients.flatMap((userId) =>
        channels.map((channel) =>
          qstash.publishJSON({
            url: deliveryUrl,
            body: {
              notificationId,
              userId,
              channel,
              deliveredAt: Date.now()
            },
            retries: 3,
            delay: "0s"
          })
        )
      )
    );
  }

  /* ========================================================================
   * Testing helpers
   * ======================================================================== */

  static resetClientsForTests(): void {
    resetRedisForTests();
    resetQStashForTests();
  }
}
