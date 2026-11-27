import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import {
  appMetaTable,
  chatThemesTable,
  profilesTable
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { ThemeConfigV1 } from "../validators/theme";

export const themeRoutes = new Hono<AppEnv>();

const UpdateMyThemeSchema = z.object({
  themeId: z.string().min(1).max(128).nullable()
});

async function getThemesVersion(db: AppEnv["Variables"]["db"]): Promise<number> {
  const [row] = await db
    .select({ value: appMetaTable.value })
    .from(appMetaTable)
    .where(eq(appMetaTable.key, "themes_version"))
    .limit(1);
  const parsed = Number(row?.value ?? "1");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function hasPlusEntitlement(_userId: string): boolean {
  // Stub: wire this to the real subscription/entitlement lookup later.
  return false;
}

function parseConfig(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

themeRoutes.get("/themes", requireAuth, async (c) => {
  const db = c.get("db");
  const version = await getThemesVersion(db);

  const etag = `"themes-v${version}"`;
  if (c.req.header("If-None-Match") === etag) {
    return c.body(null, 304, { ETag: etag });
  }

  const rows = await db
    .select({
      id: chatThemesTable.id,
      slug: chatThemesTable.slug,
      name: chatThemesTable.name,
      isPremium: chatThemesTable.is_premium,
      sortOrder: chatThemesTable.sort_order,
      config: chatThemesTable.config,
      wallpaperKey: chatThemesTable.wallpaper_key,
      previewKey: chatThemesTable.preview_key
    })
    .from(chatThemesTable)
    .where(eq(chatThemesTable.status, "published"))
    .orderBy(asc(chatThemesTable.sort_order), asc(chatThemesTable.name));

  const themes = rows.map((row) => ({
    ...row,
    isPremium: row.isPremium === 1,
    config: parseConfig(row.config)
  }));

  return c.json(
    { version, themes },
    200,
    { ETag: etag }
  );
});

themeRoutes.get("/themes/stream", requireAuth, async (c) => {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
    return ApiResponse.badRequest(c, "WebSocket upgrade required");
  }
  const id = c.env.THEME_BROADCASTER.idFromName("global");
  return c.env.THEME_BROADCASTER.get(id).fetch(c.req.raw);
});

themeRoutes.put("/me/chat-theme", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateMyThemeSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid theme selection", parsed.error.issues);
  }

  const { themeId } = parsed.data;

  if (themeId) {
    const [theme] = await db
      .select({
        id: chatThemesTable.id,
        status: chatThemesTable.status,
        isPremium: chatThemesTable.is_premium
      })
      .from(chatThemesTable)
      .where(eq(chatThemesTable.id, themeId))
      .limit(1);

    if (!theme || theme.status !== "published") {
      return ApiResponse.unprocessable(c, "Theme is not available");
    }
    if (theme.isPremium && !hasPlusEntitlement(userId)) {
      return ApiResponse.forbidden(c, "Plus subscription required for this theme");
    }
  }

  const [profile] = await db
    .select({ id: profilesTable.id })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  if (profile) {
    await db
      .update(profilesTable)
      .set({ chat_theme_id: themeId })
      .where(eq(profilesTable.user_id, userId));
  } else {
    await db.insert(profilesTable).values({
      id: crypto.randomUUID(),
      user_id: userId,
      chat_theme_id: themeId,
      status: "free",
      find_me: "everyone",
      friend_requests: "everyone",
      created_at: Date.now()
    });
  }

  return ApiResponse.ok(c, "Chat theme updated", { chatThemeId: themeId });
});

export { ThemeConfigV1 };
