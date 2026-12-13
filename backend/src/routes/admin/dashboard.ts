import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { usersTable } from "../../db/schema";
import { requireAuth } from "../../middleware/auth";
import type { AppEnv } from "../../types";
import { ApiResponse } from "../../utils/api-response";

export const adminDashboardRoutes = new Hono<AppEnv>();

const DAY_MS = 86_400_000;
const SERIES_DAYS = 30;

type DashboardTotals = {
  users: number;
  admins: number;
  profiles: number;
  conversations: number;
  activeConversations: number;
  notes: number;
  activeNotes: number;
  friendships: number;
  devices: number;
  publishedThemes: number;
  appReleases: number;
};

type DailyCount = { day: string; count: number };

adminDashboardRoutes.use("*", requireAuth, async (c, next) => {
  const [user] = await c.get("db")
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, c.get("userId")))
    .limit(1);

  if (!user || user.role !== "admin") {
    return ApiResponse.forbidden(c, "Admin access required");
  }

  await next();
});

adminDashboardRoutes.get("/stats", async (c) => {
  const now = Date.now();
  const todayStart = Math.floor(now / DAY_MS) * DAY_MS;
  const startOfSeries = todayStart - (SERIES_DAYS - 1) * DAY_MS;
  const d1 = c.env.DB;

  const [totalsResult, profileDays, conversationDays, noteDays] =
    await Promise.all([
      d1.prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users,
           (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins,
           (SELECT COUNT(*) FROM profiles) AS profiles,
           (SELECT COUNT(*) FROM chat_conversations) AS conversations,
           (SELECT COUNT(*) FROM chat_conversations
             WHERE last_message_at >= ?) AS activeConversations,
           (SELECT COUNT(*) FROM notes) AS notes,
           (SELECT COUNT(*) FROM notes WHERE trashed_at IS NULL) AS activeNotes,
           (SELECT COUNT(DISTINCT CASE
             WHEN user_id < friend_id THEN user_id || ':' || friend_id
             ELSE friend_id || ':' || user_id
           END) FROM friendships) AS friendships,
           (SELECT COUNT(*) FROM device_tokens) AS devices,
           (SELECT COUNT(*) FROM chat_themes WHERE status = 'published') AS publishedThemes,
           (SELECT COUNT(*) FROM app_releases) AS appReleases`
      )
        .bind(startOfSeries)
        .first<DashboardTotals>(),
      d1.prepare(
        `SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS count
         FROM profiles
         WHERE created_at >= ?
         GROUP BY day`
      )
        .bind(startOfSeries)
        .all<DailyCount>(),
      d1.prepare(
        `SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS count
         FROM chat_conversations
         WHERE created_at >= ?
         GROUP BY day`
      )
        .bind(startOfSeries)
        .all<DailyCount>(),
      d1.prepare(
        `SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS count
         FROM notes
         WHERE created_at >= ?
         GROUP BY day`
      )
        .bind(startOfSeries)
        .all<DailyCount>()
    ]);

  const totals: DashboardTotals = {
    users: totalsResult?.users ?? 0,
    admins: totalsResult?.admins ?? 0,
    profiles: totalsResult?.profiles ?? 0,
    conversations: totalsResult?.conversations ?? 0,
    activeConversations: totalsResult?.activeConversations ?? 0,
    notes: totalsResult?.notes ?? 0,
    activeNotes: totalsResult?.activeNotes ?? 0,
    friendships: totalsResult?.friendships ?? 0,
    devices: totalsResult?.devices ?? 0,
    publishedThemes: totalsResult?.publishedThemes ?? 0,
    appReleases: totalsResult?.appReleases ?? 0
  };

  const profilesByDay = new Map(
    (profileDays.results ?? []).map((row) => [row.day, row.count])
  );
  const conversationsByDay = new Map(
    (conversationDays.results ?? []).map((row) => [row.day, row.count])
  );
  const notesByDay = new Map(
    (noteDays.results ?? []).map((row) => [row.day, row.count])
  );
  const daily = Array.from({ length: SERIES_DAYS }, (_, index) => {
    const date = new Date(startOfSeries + index * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      profiles: profilesByDay.get(date) ?? 0,
      conversations: conversationsByDay.get(date) ?? 0,
      notes: notesByDay.get(date) ?? 0
    };
  });

  return ApiResponse.ok(c, "Dashboard stats retrieved", {
    generatedAt: now,
    totals,
    daily
  });
});
