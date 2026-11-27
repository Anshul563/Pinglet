import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  appMetaTable,
  chatThemesTable,
  themeAuditLogTable,
  usersTable
} from "../../db/schema";
import { requireAuth } from "../../middleware/auth";
import type { AppEnv } from "../../types";
import { ApiResponse } from "../../utils/api-response";
import { ThemeConfigV1 } from "../../validators/theme";

export const adminThemeRoutes = new Hono<AppEnv>();

adminThemeRoutes.use("*", requireAuth, async (c, next) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!user || user.role !== "admin") {
    return ApiResponse.forbidden(c, "Admin access required");
  }
  await next();
});

const StatusSchema = z.enum(["draft", "published", "archived"]);

const CreateThemeSchema = z
  .object({
    slug: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/),
    name: z.string().min(1).max(120),
    status: StatusSchema.optional(),
    isPremium: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
    config: ThemeConfigV1,
    wallpaperKey: z.string().max(512).nullable().optional(),
    previewKey: z.string().max(512).nullable().optional()
  })
  .strict();

const UpdateThemeSchema = z
  .object({
    slug: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/).optional(),
    name: z.string().min(1).max(120).optional(),
    status: StatusSchema.optional(),
    isPremium: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
    config: ThemeConfigV1.optional(),
    wallpaperKey: z.string().max(512).nullable().optional(),
    previewKey: z.string().max(512).nullable().optional()
  })
  .strict();

const UploadUrlSchema = z.object({
  kind: z.enum(["wallpaper", "preview"]),
  contentType: z.string().min(1).max(128)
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

async function audit(
  db: AppEnv["Variables"]["db"],
  adminId: string,
  action: string,
  themeId: string | null
): Promise<void> {
  await db.insert(themeAuditLogTable).values({
    id: crypto.randomUUID(),
    admin_id: adminId,
    action,
    theme_id: themeId,
    created_at: Date.now()
  });
}

async function bumpVersionAndNotify(c: any): Promise<number> {
  const db = c.get("db");
  await db
    .update(appMetaTable)
    .set({ value: sql`CAST(CAST(value AS INTEGER) + 1 AS TEXT)` })
    .where(eq(appMetaTable.key, "themes_version"));
  const version = await getThemesVersion(db);
  try {
    const id = c.env.THEME_BROADCASTER.idFromName("global");
    const stub = c.env.THEME_BROADCASTER.get(id);
    await stub.fetch("http://broadcast/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version })
    });
  } catch {
    // Broadcast is best-effort; clients recover through the ETag refetch.
  }
  return version;
}

function parseConfig(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function toAdminTheme(row: typeof chatThemesTable.$inferSelect) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    isPremium: row.is_premium === 1,
    sortOrder: row.sort_order,
    config: parseConfig(row.config),
    wallpaperKey: row.wallpaper_key,
    previewKey: row.preview_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at
  };
}

adminThemeRoutes.get("/", async (c) => {
  const db = c.get("db");
  const themes = await db
    .select()
    .from(chatThemesTable)
    .orderBy(asc(chatThemesTable.sort_order), asc(chatThemesTable.name));
  return ApiResponse.ok(c, "Themes retrieved", themes.map(toAdminTheme));
});

adminThemeRoutes.get("/:id", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const [theme] = await db
    .select()
    .from(chatThemesTable)
    .where(eq(chatThemesTable.id, id))
    .limit(1);
  if (!theme) return ApiResponse.notFound(c, "Theme not found");
  return ApiResponse.ok(c, "Theme retrieved", toAdminTheme(theme));
});

adminThemeRoutes.get("/:id/audit", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const entries = await db
    .select()
    .from(themeAuditLogTable)
    .where(eq(themeAuditLogTable.theme_id, id))
    .orderBy(sql`${themeAuditLogTable.created_at} DESC`);
  return ApiResponse.ok(
    c,
    "Audit log retrieved",
    entries.map((entry) => ({
      id: entry.id,
      adminId: entry.admin_id,
      action: entry.action,
      themeId: entry.theme_id,
      createdAt: entry.created_at
    }))
  );
});

adminThemeRoutes.post("/", async (c) => {
  const adminId = c.get("userId");
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = CreateThemeSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid theme", parsed.error.issues);
  }
  const data = parsed.data;
  const now = Date.now();
  const status = data.status ?? "draft";

  const [existing] = await db
    .select({ id: chatThemesTable.id })
    .from(chatThemesTable)
    .where(eq(chatThemesTable.slug, data.slug))
    .limit(1);
  if (existing) {
    return ApiResponse.conflict(c, "Slug already in use");
  }

  const id = crypto.randomUUID();
  await db.insert(chatThemesTable).values({
    id,
    slug: data.slug,
    name: data.name,
    status,
    is_premium: data.isPremium ? 1 : 0,
    sort_order: data.sortOrder ?? 0,
    config: JSON.stringify(data.config),
    wallpaper_key: data.wallpaperKey ?? null,
    preview_key: data.previewKey ?? null,
    created_by: adminId,
    created_at: now,
    updated_at: now,
    published_at: status === "published" ? now : null
  });
  await audit(db, adminId, "create", id);

  if (status === "published") {
    await bumpVersionAndNotify(c);
  }

  return ApiResponse.created(c, "Theme created", { id });
});

adminThemeRoutes.put("/upload", async (c) => {
  const bucket = c.env.AVATARS;
  const url = new URL(c.req.url);
  const key = url.searchParams.get("key");
  if (!key || !key.startsWith("themes/")) {
    return ApiResponse.badRequest(c, "Missing or invalid key");
  }
  const contentType = c.req.header("Content-Type") ?? "application/octet-stream";
  if (!contentType.startsWith("image/")) {
    return ApiResponse.unprocessable(c, "Only image uploads are allowed");
  }
  const data = await c.req.arrayBuffer();
  if (data.byteLength === 0 || data.byteLength > 3 * 1024 * 1024) {
    return ApiResponse.unprocessable(c, "Image must be between 1 byte and 3MB");
  }
  await bucket.put(key, data, { httpMetadata: { contentType } });
  return ApiResponse.ok(c, "Uploaded", { key });
});

adminThemeRoutes.put("/:id", async (c) => {
  const adminId = c.get("userId");
  const db = c.get("db");
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateThemeSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid theme", parsed.error.issues);
  }

  const [existing] = await db
    .select()
    .from(chatThemesTable)
    .where(eq(chatThemesTable.id, id))
    .limit(1);
  if (!existing) {
    return ApiResponse.notFound(c, "Theme not found");
  }

  const data = parsed.data;
  const now = Date.now();
  const wasPublished = existing.status === "published";
  const nextStatus = data.status ?? existing.status;
  const becomesPublished = nextStatus === "published" && existing.status !== "published";

  const update: Record<string, unknown> = { updated_at: now };
  if (data.slug !== undefined) update.slug = data.slug;
  if (data.name !== undefined) update.name = data.name;
  if (data.status !== undefined) update.status = data.status;
  if (data.isPremium !== undefined) update.is_premium = data.isPremium ? 1 : 0;
  if (data.sortOrder !== undefined) update.sort_order = data.sortOrder;
  if (data.config !== undefined) update.config = JSON.stringify(data.config);
  if (data.wallpaperKey !== undefined) update.wallpaper_key = data.wallpaperKey;
  if (data.previewKey !== undefined) update.preview_key = data.previewKey;
  if (becomesPublished) update.published_at = now;
  if (nextStatus !== "published") update.published_at = null;

  if (data.slug && data.slug !== existing.slug) {
    const [slugClash] = await db
      .select({ id: chatThemesTable.id })
      .from(chatThemesTable)
      .where(eq(chatThemesTable.slug, data.slug))
      .limit(1);
    if (slugClash) {
      return ApiResponse.conflict(c, "Slug already in use");
    }
  }

  if (wasPublished || becomesPublished || nextStatus === "published") {
    await db.batch([
      db.update(chatThemesTable).set(update).where(eq(chatThemesTable.id, id)),
      db
        .update(appMetaTable)
        .set({ value: sql`CAST(CAST(value AS INTEGER) + 1 AS TEXT)` })
        .where(eq(appMetaTable.key, "themes_version"))
    ]);
  } else {
    await db.update(chatThemesTable).set(update).where(eq(chatThemesTable.id, id));
  }

  await audit(db, adminId, "update", id);

  if (wasPublished || becomesPublished || nextStatus === "published") {
    const version = await getThemesVersion(db);
    try {
      const stub = c.env.THEME_BROADCASTER.get(
        c.env.THEME_BROADCASTER.idFromName("global")
      );
      await stub.fetch("http://broadcast/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version })
      });
    } catch {
      // Clients recover through the ETag refetch.
    }
  }

  return ApiResponse.ok(c, "Theme updated", { id });
});

adminThemeRoutes.post("/:id/publish", async (c) => {
  const adminId = c.get("userId");
  const db = c.get("db");
  const id = c.req.param("id");
  const [existing] = await db
    .select({ status: chatThemesTable.status })
    .from(chatThemesTable)
    .where(eq(chatThemesTable.id, id))
    .limit(1);
  if (!existing) return ApiResponse.notFound(c, "Theme not found");

  const now = Date.now();
  await db.batch([
    db
      .update(chatThemesTable)
      .set({ status: "published", published_at: now, updated_at: now })
      .where(eq(chatThemesTable.id, id)),
    db
      .update(appMetaTable)
      .set({ value: sql`CAST(CAST(value AS INTEGER) + 1 AS TEXT)` })
      .where(eq(appMetaTable.key, "themes_version"))
  ]);
  await audit(db, adminId, "publish", id);

  const version = await getThemesVersion(db);
  try {
    const stub = c.env.THEME_BROADCASTER.get(
      c.env.THEME_BROADCASTER.idFromName("global")
    );
    await stub.fetch("http://broadcast/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version })
    });
  } catch {
    // Clients recover through the ETag refetch.
  }

  return ApiResponse.ok(c, "Theme published", { id, version });
});

adminThemeRoutes.post("/:id/unpublish", async (c) => {
  const adminId = c.get("userId");
  const db = c.get("db");
  const id = c.req.param("id");
  const [existing] = await db
    .select({ status: chatThemesTable.status })
    .from(chatThemesTable)
    .where(eq(chatThemesTable.id, id))
    .limit(1);
  if (!existing) return ApiResponse.notFound(c, "Theme not found");

  const now = Date.now();
  await db.batch([
    db
      .update(chatThemesTable)
      .set({ status: "draft", published_at: null, updated_at: now })
      .where(eq(chatThemesTable.id, id)),
    db
      .update(appMetaTable)
      .set({ value: sql`CAST(CAST(value AS INTEGER) + 1 AS TEXT)` })
      .where(eq(appMetaTable.key, "themes_version"))
  ]);
  await audit(db, adminId, "unpublish", id);

  const version = await getThemesVersion(db);
  try {
    const stub = c.env.THEME_BROADCASTER.get(
      c.env.THEME_BROADCASTER.idFromName("global")
    );
    await stub.fetch("http://broadcast/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version })
    });
  } catch {
    // Clients recover through the ETag refetch.
  }

  return ApiResponse.ok(c, "Theme unpublished", { id, version });
});

adminThemeRoutes.delete("/:id", async (c) => {
  const adminId = c.get("userId");
  const db = c.get("db");
  const id = c.req.param("id");
  const [existing] = await db
    .select({ status: chatThemesTable.status })
    .from(chatThemesTable)
    .where(eq(chatThemesTable.id, id))
    .limit(1);
  if (!existing) return ApiResponse.notFound(c, "Theme not found");

  const wasPublished = existing.status === "published";
  const now = Date.now();
  if (wasPublished) {
    await db.batch([
      db
        .update(chatThemesTable)
        .set({ status: "archived", published_at: null, updated_at: now })
        .where(eq(chatThemesTable.id, id)),
      db
        .update(appMetaTable)
        .set({ value: sql`CAST(CAST(value AS INTEGER) + 1 AS TEXT)` })
        .where(eq(appMetaTable.key, "themes_version"))
    ]);
  } else {
    await db
      .update(chatThemesTable)
      .set({ status: "archived", published_at: null, updated_at: now })
      .where(eq(chatThemesTable.id, id));
  }
  await audit(db, adminId, "archive", id);

  if (wasPublished) {
    const version = await getThemesVersion(db);
    try {
      const stub = c.env.THEME_BROADCASTER.get(
        c.env.THEME_BROADCASTER.idFromName("global")
      );
      await stub.fetch("http://broadcast/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version })
      });
    } catch {
      // Clients recover through the ETag refetch.
    }
  }

  return ApiResponse.ok(c, "Theme archived", { id });
});

adminThemeRoutes.post("/upload-url", async (c) => {
  const db = c.get("db");
  const body = await c.req.json().catch(() => null);
  const parsed = UploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid upload request", parsed.error.issues);
  }
  const { kind, contentType } = parsed.data;
  if (!contentType.startsWith("image/")) {
    return ApiResponse.unprocessable(c, "Only image uploads are allowed");
  }

  const ext = contentType.split("/")[1]?.split("+")[0] ?? "bin";
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : "bin";
  const key = `themes/${kind}/${crypto.randomUUID()}.${safeExt}`;

  return ApiResponse.ok(c, "Upload URL created", {
    key,
    uploadUrl: `/api/admin/themes/upload?key=${encodeURIComponent(key)}`,
    method: "PUT",
    maxBytes: 3 * 1024 * 1024
  });
});

export default adminThemeRoutes;
