import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { profilesTable } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const avatarRoutes = new Hono<AppEnv>();

const MAX_BYTES = 5 * 1024 * 1024;

function extFor(mime: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/bmp": "bmp",
    "image/tiff": "tiff",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/avif": "avif",
    "image/svg+xml": "svg",
  };
  if (map[mime]) return map[mime];
  const subtype = mime.split("/")[1]?.split("+")[0]?.split(";")[0]?.trim();
  return subtype && /^[a-z0-9]+$/.test(subtype) ? subtype : "img";
}

// POST /api/avatars  (multipart/form-data, field "avatar" or "file")
avatarRoutes.post("/", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const bucket = c.env.AVATARS;

  const body = await c.req.parseBody().catch(() => null);
  if (!body) {
    return ApiResponse.unprocessable(c, "Invalid multipart body");
  }

  const file = (body.avatar ?? body.file) as File | undefined;
  if (!file || typeof file === "string") {
    return ApiResponse.unprocessable(c, "Missing avatar file (field 'avatar')");
  }

  let contentType = (file.type || "").toLowerCase();
  if (!contentType.startsWith("image/")) {
    // Fall back to filename extension.
    const name = (file as any).name || "";
    const ext = name.split(".").pop()?.toLowerCase();
    const byExt: Record<string, string> = {
      jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
      gif: "image/gif", bmp: "image/bmp", tiff: "image/tiff", tif: "image/tiff",
      heic: "image/heic", heif: "image/heif", avif: "image/avif", svg: "image/svg+xml",
    };
    if (ext && byExt[ext]) contentType = byExt[ext];
  }
  if (!contentType.startsWith("image/")) {
    return ApiResponse.unprocessable(c, "Unsupported image type");
  }
  if (file.size === 0) {
    return ApiResponse.unprocessable(c, "Empty image file");
  }
  if (file.size > MAX_BYTES) {
    return ApiResponse.unprocessable(c, "Image too large (max 5MB)");
  }

  // Upsert profile row and fetch old key for cleanup.
  const [existing] = await db
    .select({ avatar_key: profilesTable.avatar_key })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  const key = `avatars/${userId}/${crypto.randomUUID()}.${extFor(contentType)}`;
  const data = await file.arrayBuffer();
  await bucket.put(key, data, {
    httpMetadata: { contentType },
  });

  const now = Date.now();
  if (existing) {
    await db
      .update(profilesTable)
      .set({ avatar_key: key })
      .where(eq(profilesTable.user_id, userId));
  } else {
    await db.insert(profilesTable).values({
      id: crypto.randomUUID(),
      user_id: userId,
      avatar_key: key,
      status: "free",
      created_at: now,
    });
  }

  // Best-effort delete of previous object.
  if (existing?.avatar_key && existing.avatar_key !== key) {
    try {
      await bucket.delete(existing.avatar_key);
    } catch {
      // ignore
    }
  }

  return ApiResponse.ok(c, "Avatar uploaded", { key, url: `/api/avatars/${key}` });
});

// GET /api/avatars/me  (current user's avatar key/url)
avatarRoutes.get("/me", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const [row] = await db
    .select({ avatar_key: profilesTable.avatar_key })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);
  const key = row?.avatar_key ?? null;
  return ApiResponse.ok(c, "Avatar retrieved", {
    key,
    url: key ? `/api/avatars/${key}` : null,
  });
});

function etagMatches(header: string, etag: string): boolean {
  if (header.trim() === "*") return true;
  const normalize = (value: string) => value.trim().replace(/^W\//, "");
  const target = normalize(etag);
  return header.split(",").some((candidate) => normalize(candidate) === target);
}

function avatarHeaders(obj: R2Object | R2ObjectBody): Headers {
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  return headers;
}

// GET /api/avatars/*  (public serve)
avatarRoutes.get("/*", async (c) => {
  const bucket = c.env.AVATARS;
  // path after /api/avatars/
  const url = new URL(c.req.url);
  const prefix = "/api/avatars/";
  const idx = url.pathname.indexOf(prefix);
  const key = idx >= 0 ? decodeURIComponent(url.pathname.slice(idx + prefix.length)) : "";
  if (!key) return ApiResponse.notFound(c, "Avatar not found");

  // Avoid reading the object body when a cached client already has it.
  const ifNoneMatch = c.req.header("if-none-match");
  if (ifNoneMatch) {
    const meta = await bucket.head(key);
    if (!meta) return ApiResponse.notFound(c, "Avatar not found");
    const headers = avatarHeaders(meta);
    if (etagMatches(ifNoneMatch, meta.httpEtag)) {
      return new Response(null, { status: 304, headers });
    }
  }

  const obj = await bucket.get(key);
  if (!obj) return ApiResponse.notFound(c, "Avatar not found");

  return new Response(obj.body, { headers: avatarHeaders(obj) });
});

// DELETE /api/avatars  (remove current avatar)
avatarRoutes.delete("/", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");
  const bucket = c.env.AVATARS;

  const [existing] = await db
    .select({ avatar_key: profilesTable.avatar_key })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  if (existing?.avatar_key) {
    try {
      await bucket.delete(existing.avatar_key);
    } catch {
      // ignore
    }
    await db
      .update(profilesTable)
      .set({ avatar_key: null })
      .where(eq(profilesTable.user_id, userId));
  }

  return ApiResponse.ok(c, "Avatar removed", { removed: true });
});