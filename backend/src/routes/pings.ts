import { Hono } from "hono";
import { z } from "zod";
import { publishPingNew, publishPingReaction } from "../lib/ably";
import { normalizeBlurhash } from "../lib/blurhash";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const MAX_VOICE_BYTES = 3 * 1024 * 1024;
const MAX_AUDIENCE_SIZE = 100;
const MAX_MEDIA_DURATION_MS = 15_000;
const UPLOAD_TTL_MS = 15 * 60 * 1000;
const MAX_DAILY_PINGS = 30;
const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"] as const;
const TEXT_BACKGROUNDS = [
  "#6D4AFF",
  "#E34B6F",
  "#FF9F43",
  "#21A179",
  "#1D9BF0",
  "#8B5CF6"
] as const;

const blurHashSchema = z
  .string()
  .trim()
  .min(6)
  .max(200)
  .refine((value) => normalizeBlurhash(value) !== null, {
    message: "Invalid blurhash"
  });

const uploadUrlSchema = z.object({
  type: z.enum(["image", "video", "voice"]),
  mimeType: z.string().min(3).max(100),
  sizeBytes: z.number().int().positive(),
  durationMs: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().max(8192).optional(),
  height: z.number().int().positive().max(8192).optional(),
  blurHash: blurHashSchema.optional()
});

const createPingSchema = z.object({
  type: z.enum(["image", "video", "text", "voice"]),
  body: z.string().max(280).optional(),
  bg: z.string().optional(),
  attachmentId: z.string().min(1).max(64).optional(),
  audienceType: z.enum(["friends", "selected", "circle"]).default("selected"),
  selectedUserIds: z.array(z.string().min(1).max(64)).max(MAX_AUDIENCE_SIZE).default([]),
  durationHours: z.union([z.literal(1), z.literal(6), z.literal(24)]).default(24)
});

const reactionSchema = z.object({
  emoji: z.enum(REACTION_EMOJIS)
});

const replySchema = z.object({
  clientMessageId: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(4000)
});

const reportSchema = z.object({
  reason: z.string().trim().min(3).max(1000)
});

type PingRow = {
  id: string;
  owner_id: string;
  type: "image" | "video" | "text" | "voice";
  body: string | null;
  bg: string | null;
  attachment_id: string | null;
  thumb_key: string | null;
  audience_type: "friends" | "circle" | "selected";
  circle_id: string | null;
  created_at: number;
  expires_at: number;
  deleted_at: number | null;
  r2_key?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  duration_ms?: number | null;
  blur_hash?: string | null;
  my_reaction?: string | null;
};

type FriendRow = {
  id: string;
  first_name: string;
  last_name: string;
  username: string | null;
  avatar_key: string | null;
};

type PingUploadRow = {
  id: string;
  r2_key: string;
  thumb_r2_key: string | null;
  thumb_uploaded_at: number | null;
  type: "image" | "video" | "voice";
  duration_ms: number | null;
  blur_hash: string | null;
  status: "pending" | "uploaded";
  ping_id: string | null;
  expires_at: number;
};

export const pingRoutes = new Hono<AppEnv>();
pingRoutes.use("*", requireAuth);

function mediaUrl(pingId: string): string {
  return `/api/pings/${encodeURIComponent(pingId)}/media`;
}

function thumbnailUrl(pingId: string): string {
  return `/api/pings/${encodeURIComponent(pingId)}/thumbnail`;
}

function publicPing(ping: PingRow) {
  return {
    id: ping.id,
    ownerId: ping.owner_id,
    type: ping.type,
    body: ping.body,
    bg: ping.bg,
    createdAt: ping.created_at,
    expiresAt: ping.expires_at,
    durationMs: ping.duration_ms ?? null,
    mediaUrl: ping.attachment_id ? mediaUrl(ping.id) : null,
    thumbnailUrl: ping.thumb_key ? thumbnailUrl(ping.id) : null,
    blurHash: ping.blur_hash ?? null,
    reaction: ping.my_reaction ?? null
  };
}

async function getAccessiblePing(
  env: AppEnv["Bindings"],
  pingId: string,
  userId: string,
  now = Date.now()
): Promise<PingRow | null> {
  return env.DB.prepare(
    `SELECT p.id, p.owner_id, p.type, p.body, p.bg, p.attachment_id,
            p.thumb_key, p.audience_type, p.circle_id, p.created_at,
            p.expires_at, p.deleted_at, u.r2_key, u.mime_type, u.size_bytes,
            u.duration_ms, u.blur_hash,
            (SELECT r.emoji FROM ping_reactions r
             WHERE r.ping_id = p.id AND r.user_id = ?) AS my_reaction
     FROM pings p
     LEFT JOIN ping_uploads u ON u.id = p.attachment_id AND u.ping_id = p.id
     WHERE p.id = ? AND p.deleted_at IS NULL AND p.expires_at > ?
       AND (
         p.owner_id = ?
         OR (
           EXISTS (
             SELECT 1 FROM ping_audience pa
             WHERE pa.ping_id = p.id AND pa.user_id = ?
           )
           AND NOT EXISTS (
             SELECT 1 FROM blocks b
             WHERE (b.blocker_id = p.owner_id AND b.blocked_id = ?)
                OR (b.blocker_id = ? AND b.blocked_id = p.owner_id)
           )
           AND NOT EXISTS (
             SELECT 1 FROM ping_mutes pm
             WHERE pm.user_id = ? AND pm.owner_id = p.owner_id
           )
         )
       )
     LIMIT 1`
  )
    .bind(userId, pingId, now, userId, userId, userId, userId, userId)
    .first<PingRow>();
}

async function acceptedFriendIds(
  env: AppEnv["Bindings"],
  userId: string,
  limit = MAX_AUDIENCE_SIZE + 1
): Promise<string[]> {
  const { results = [] } = await env.DB.prepare(
    `SELECT f.friend_id AS user_id
     FROM friendships f
     INNER JOIN friendships reciprocal
       ON reciprocal.user_id = f.friend_id AND reciprocal.friend_id = f.user_id
     WHERE f.user_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = f.user_id AND b.blocked_id = f.friend_id)
            OR (b.blocker_id = f.friend_id AND b.blocked_id = f.user_id)
       )
     ORDER BY f.friend_id
     LIMIT ?`
  )
    .bind(userId, limit)
    .all<{ user_id: string }>();
  return results.map((row) => row.user_id);
}

pingRoutes.get("/friends", async (c) => {
  const userId = c.get("userId");
  const { results = [] } = await c.env.DB.prepare(
    `SELECT u.id, u.first_name, u.last_name, un.username, p.avatar_key
     FROM friendships f
     INNER JOIN friendships reciprocal
       ON reciprocal.user_id = f.friend_id AND reciprocal.friend_id = f.user_id
     INNER JOIN users u ON u.id = f.friend_id
     LEFT JOIN usernames un ON un.user_id = u.id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE f.user_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = f.user_id AND b.blocked_id = f.friend_id)
            OR (b.blocker_id = f.friend_id AND b.blocked_id = f.user_id)
       )
     ORDER BY u.first_name, u.last_name, u.id`
  )
    .bind(userId)
    .all<FriendRow>();

  return ApiResponse.ok(
    c,
    "Friends retrieved",
    results.map((friend) => ({
      id: friend.id,
      firstName: friend.first_name,
      lastName: friend.last_name,
      username: friend.username,
      avatarUrl: friend.avatar_key
        ? `/api/avatars/${encodeURIComponent(friend.avatar_key)}`
        : null
    }))
  );
});

pingRoutes.get("/feed", async (c) => {
  const userId = c.get("userId");
  const now = Date.now();
  const { results = [] } = await c.env.DB.prepare(
    `SELECT p.id, p.owner_id, p.type, p.body, p.bg, p.attachment_id,
            p.thumb_key, p.audience_type, p.circle_id, p.created_at,
            p.expires_at, p.deleted_at, u.duration_ms, u.blur_hash,
            owner.first_name, owner.last_name, un.username,
            profile.avatar_key,
            EXISTS (
              SELECT 1 FROM ping_views v
              WHERE v.ping_id = p.id AND v.viewer_id = ?
            ) AS seen,
            (SELECT r.emoji FROM ping_reactions r
             WHERE r.ping_id = p.id AND r.user_id = ?) AS my_reaction
     FROM ping_audience pa
     INNER JOIN pings p ON p.id = pa.ping_id
     INNER JOIN users owner ON owner.id = p.owner_id
     LEFT JOIN usernames un ON un.user_id = owner.id
     LEFT JOIN profiles profile ON profile.user_id = owner.id
     LEFT JOIN ping_uploads u ON u.id = p.attachment_id AND u.ping_id = p.id
     WHERE pa.user_id = ? AND p.owner_id <> ?
       AND p.expires_at > ? AND p.deleted_at IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = p.owner_id AND b.blocked_id = ?)
            OR (b.blocker_id = ? AND b.blocked_id = p.owner_id)
       )
       AND NOT EXISTS (
         SELECT 1 FROM ping_mutes pm
         WHERE pm.user_id = ? AND pm.owner_id = p.owner_id
       )
     ORDER BY p.created_at DESC
     LIMIT 300`
  )
    .bind(userId, userId, userId, userId, now, userId, userId, userId)
    .all<
      PingRow & {
        first_name: string;
        last_name: string;
        username: string | null;
        avatar_key: string | null;
        seen: number;
      }
    >();

  type OwnerGroup = {
    ownerId: string;
    firstName: string;
    lastName: string;
    username: string | null;
    avatarUrl: string | null;
    unseenCount: number;
    newestAt: number;
    pings: (ReturnType<typeof publicPing> & { seen: boolean })[];
  };
  const groups = new Map<string, OwnerGroup>();

  for (const ping of results) {
    let group = groups.get(ping.owner_id);
    if (!group) {
      group = {
        ownerId: ping.owner_id,
        firstName: ping.first_name,
        lastName: ping.last_name,
        username: ping.username,
        avatarUrl: ping.avatar_key
          ? `/api/avatars/${encodeURIComponent(ping.avatar_key)}`
          : null,
        unseenCount: 0,
        newestAt: ping.created_at,
        pings: []
      };
      groups.set(ping.owner_id, group);
    }

    group.newestAt = Math.max(group.newestAt, ping.created_at);
    if (!ping.seen) group.unseenCount += 1;
    group.pings.push({ ...publicPing(ping), seen: Boolean(ping.seen) });
  }

  const feed = [...groups.values()]
    .sort(
      (left, right) =>
        Number(right.unseenCount > 0) - Number(left.unseenCount > 0) ||
        right.newestAt - left.newestAt
    )
    .map(({ newestAt: _newestAt, ...group }) => group);

  return ApiResponse.ok(c, "Ping feed retrieved", feed);
});

pingRoutes.get("/mine", async (c) => {
  const userId = c.get("userId");
  const now = Date.now();
  const { results = [] } = await c.env.DB.prepare(
    `SELECT p.id, p.owner_id, p.type, p.body, p.bg, p.attachment_id,
            p.thumb_key, p.audience_type, p.circle_id, p.created_at,
            p.expires_at, p.deleted_at, u.duration_ms, u.blur_hash,
            COUNT(v.viewer_id) AS view_count,
            (SELECT r.emoji FROM ping_reactions r
             WHERE r.ping_id = p.id AND r.user_id = ?) AS my_reaction
     FROM pings p
     LEFT JOIN ping_uploads u ON u.id = p.attachment_id AND u.ping_id = p.id
     LEFT JOIN ping_views v ON v.ping_id = p.id
     WHERE p.owner_id = ? AND p.deleted_at IS NULL AND p.expires_at > ?
     GROUP BY p.id
     ORDER BY p.created_at DESC`
  )
    .bind(userId, userId, now)
    .all<PingRow & { view_count: number }>();

  return ApiResponse.ok(
    c,
    "Your pings retrieved",
    results.map((ping) => ({
      ...publicPing(ping),
      viewCount: ping.view_count
    }))
  );
});

pingRoutes.post("/upload-url", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = uploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid ping upload request", parsed.error.issues);
  }

  const input = parsed.data;
  const maxBytes =
    input.type === "video"
      ? MAX_VIDEO_BYTES
      : input.type === "voice"
        ? MAX_VOICE_BYTES
        : MAX_IMAGE_BYTES;
  const supportedMimeTypes: Record<typeof input.type, string[]> = {
    image: ["image/jpeg", "image/png", "image/webp"],
    video: ["video/mp4"],
    voice: ["audio/mp4", "audio/aac", "audio/wav", "audio/mpeg"]
  };

  if (input.sizeBytes > maxBytes) {
    return ApiResponse.unprocessable(
      c,
      `Media exceeds the ${Math.floor(maxBytes / (1024 * 1024))} MB limit`
    );
  }
  if (!supportedMimeTypes[input.type].includes(input.mimeType)) {
    return ApiResponse.unprocessable(c, "Unsupported media format");
  }
  if (
    (input.type === "video" || input.type === "voice") &&
    (!input.durationMs ||
      input.durationMs < 1 ||
      input.durationMs > MAX_MEDIA_DURATION_MS)
  ) {
    return ApiResponse.unprocessable(c, "Video and voice pings must be 15 seconds or shorter");
  }

  const now = Date.now();
  const userId = c.get("userId");
  const pending = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count
     FROM ping_uploads
     WHERE owner_id = ? AND status = 'pending' AND expires_at > ?`
  )
    .bind(userId, now)
    .first<{ count: number }>();
  if ((pending?.count ?? 0) >= 5) {
    return ApiResponse.Error(c, "Finish or retry an existing upload first", 429);
  }

  const id = crypto.randomUUID();
  const extension = input.mimeType.split("/")[1].replace("jpeg", "jpg");
  const key = `pings/${userId}/${id}.${extension}`;
  const thumbnailKey =
    input.type === "video" || input.type === "image"
      ? `pings/${userId}/${id}-thumb.jpg`
      : null;
  const expiresAt = now + UPLOAD_TTL_MS;
  await c.env.DB.prepare(
    `INSERT INTO ping_uploads
       (id, owner_id, type, mime_type, r2_key, thumb_r2_key, expected_size_bytes,
        width, height, blur_hash, duration_ms, status, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(
      id,
      userId,
      input.type,
      input.mimeType,
      key,
      thumbnailKey,
      input.sizeBytes,
      input.width ?? null,
      input.height ?? null,
      input.blurHash ?? null,
      input.durationMs ?? null,
      expiresAt
    )
    .run();

  return ApiResponse.created(c, "Direct upload ready", {
    uploadId: id,
    uploadUrl: new URL(`/api/pings/uploads/${encodeURIComponent(id)}`, c.req.url).toString(),
    thumbnailUploadUrl: thumbnailKey
      ? new URL(
          `/api/pings/uploads/${encodeURIComponent(id)}/thumbnail`,
          c.req.url
        ).toString()
      : null,
    expiresAt,
    maxSizeBytes: maxBytes
  });
});

pingRoutes.post("/uploads/:uploadId", async (c) => {
  const userId = c.get("userId");
  const uploadId = c.req.param("uploadId");
  const now = Date.now();
  const upload = await c.env.DB.prepare(
    `SELECT id, owner_id, type, mime_type, r2_key, expected_size_bytes,
            duration_ms, width, height, status, expires_at
     FROM ping_uploads
     WHERE id = ? AND owner_id = ? AND expires_at > ?
     LIMIT 1`
  )
    .bind(uploadId, userId, now)
    .first<{
      id: string;
      owner_id: string;
      type: "image" | "video" | "voice";
      mime_type: string;
      r2_key: string;
      expected_size_bytes: number;
      duration_ms: number | null;
      width: number | null;
      height: number | null;
      status: "pending" | "uploaded";
      expires_at: number;
    }>();

  if (!upload) return ApiResponse.notFound(c, "Upload URL expired or not found");
  if (upload.status !== "pending") {
    return ApiResponse.conflict(c, "This upload has already been completed");
  }

  let form: Record<string, string | File | (string | File)[]>;
  try {
    form = await c.req.parseBody({ all: true });
  } catch (error) {
    console.error("Could not parse ping upload", error);
    return ApiResponse.badRequest(c, "Invalid upload body");
  }
  const media = form.media;
  if (!(media instanceof File)) {
    return ApiResponse.badRequest(c, "Media file is required");
  }

  const maxBytes =
    upload.type === "video"
      ? MAX_VIDEO_BYTES
      : upload.type === "voice"
        ? MAX_VOICE_BYTES
        : MAX_IMAGE_BYTES;
  if (media.type !== upload.mime_type) {
    return ApiResponse.unprocessable(c, "Uploaded media type does not match the request");
  }
  if (media.size < 1 || media.size > maxBytes || media.size > upload.expected_size_bytes) {
    return ApiResponse.unprocessable(c, "Uploaded media exceeds the allowed size");
  }
  if (
    (upload.type === "video" || upload.type === "voice") &&
    (!upload.duration_ms || upload.duration_ms > MAX_MEDIA_DURATION_MS)
  ) {
    return ApiResponse.unprocessable(c, "Video and voice pings must be 15 seconds or shorter");
  }

  const width = parseFormInteger(form.width) ?? upload.width;
  const height = parseFormInteger(form.height) ?? upload.height;
  await c.env.PINGS.put(upload.r2_key, await media.arrayBuffer(), {
    httpMetadata: { contentType: upload.mime_type },
    customMetadata: { ownerId: userId, uploadId }
  });

  const result = await c.env.DB.prepare(
    `UPDATE ping_uploads
     SET status = 'uploaded', size_bytes = ?, width = ?, height = ?, uploaded_at = ?
     WHERE id = ? AND owner_id = ? AND status = 'pending' AND expires_at > ?`
  )
    .bind(media.size, width, height, now, uploadId, userId, now)
    .run();
  if (result.meta.changes !== 1) {
    return ApiResponse.conflict(c, "Upload expired while the file was being stored");
  }

  return ApiResponse.created(c, "Ping media uploaded", {
    id: uploadId,
    type: upload.type,
    sizeBytes: media.size,
    width,
    height,
    durationMs: upload.duration_ms
  });
});

pingRoutes.post("/uploads/:uploadId/thumbnail", async (c) => {
  const userId = c.get("userId");
  const uploadId = c.req.param("uploadId");
  const now = Date.now();
  const upload = await c.env.DB.prepare(
    `SELECT id, thumb_r2_key, type, status, ping_id
     FROM ping_uploads
     WHERE id = ? AND owner_id = ? AND expires_at > ?
     LIMIT 1`
  )
    .bind(uploadId, userId, now)
    .first<{
      id: string;
      thumb_r2_key: string | null;
      type: "image" | "video" | "voice";
      status: "pending" | "uploaded";
      ping_id: string | null;
    }>();
  if (
    !upload ||
    (upload.type !== "video" && upload.type !== "image") ||
    upload.status !== "uploaded" ||
    upload.ping_id !== null ||
    !upload.thumb_r2_key
  ) {
    return ApiResponse.notFound(c, "Media thumbnail upload is unavailable");
  }

  let form: Record<string, string | File | (string | File)[]>;
  try {
    form = await c.req.parseBody({ all: true });
  } catch (error) {
    console.error("Could not parse ping thumbnail upload", error);
    return ApiResponse.badRequest(c, "Invalid thumbnail upload body");
  }
  const thumbnail = form.thumbnail;
  if (!(thumbnail instanceof File)) {
    return ApiResponse.badRequest(c, "Thumbnail file is required");
  }
  if (
    thumbnail.type !== "image/jpeg" ||
    thumbnail.size < 1 ||
    thumbnail.size > 512 * 1024
  ) {
    return ApiResponse.unprocessable(c, "Ping thumbnail must be a JPEG under 512 KB");
  }
  let blurHash: string | null = null;
  if (form.blurHash !== undefined && form.blurHash !== null && form.blurHash !== "") {
    blurHash = normalizeBlurhash(form.blurHash);
    if (!blurHash) {
      return ApiResponse.unprocessable(c, "Invalid blurhash");
    }
  }

  await c.env.PINGS.put(upload.thumb_r2_key, await thumbnail.arrayBuffer(), {
    httpMetadata: { contentType: "image/jpeg" },
    customMetadata: { ownerId: userId, uploadId, kind: "thumbnail" }
  });
  const result = await c.env.DB.prepare(
    `UPDATE ping_uploads SET blur_hash = COALESCE(?, blur_hash), thumb_uploaded_at = ?
     WHERE id = ? AND owner_id = ? AND type IN ('image', 'video') AND status = 'uploaded'
       AND ping_id IS NULL AND expires_at > ?`
  )
    .bind(blurHash, now, uploadId, userId, now)
    .run();
  if (result.meta.changes !== 1) {
    return ApiResponse.conflict(c, "Upload expired while its thumbnail was being stored");
  }
  return ApiResponse.created(c, "Ping thumbnail uploaded");
});

pingRoutes.post("/", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = createPingSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid ping", parsed.error.issues);
  }

  const input = parsed.data;
  if (input.audienceType === "circle") {
    return ApiResponse.unprocessable(c, "Circles are not available; choose friends or selected users");
  }
  if (input.type === "text") {
    if (!input.body?.trim() || !TEXT_BACKGROUNDS.includes(input.bg as (typeof TEXT_BACKGROUNDS)[number])) {
      return ApiResponse.unprocessable(c, "Text pings need up to 280 characters and a supported background");
    }
    if (input.attachmentId) {
      return ApiResponse.unprocessable(c, "Text pings cannot include media");
    }
  } else if (!input.attachmentId) {
    return ApiResponse.unprocessable(c, "Upload media before creating this ping");
  }

  const userId = c.get("userId");
  const now = Date.now();
  const utcMidnight = new Date(now);
  utcMidnight.setUTCHours(0, 0, 0, 0);
  const selectedIds = [...new Set(input.selectedUserIds)].filter((id) => id !== userId);
  if (input.audienceType !== "friends" && selectedIds.length === 0) {
    return ApiResponse.unprocessable(c, "Choose at least one friend for a selected audience");
  }

  // The daily quota, audience validation and upload lookup are independent
  // reads. Run them together so creating a ping pays one D1 round trip instead
  // of three sequential ones.
  const dailyCountPromise = c.env.DB.prepare(
    "SELECT COUNT(*) AS count FROM ping_creation_events WHERE owner_id = ? AND created_at >= ?"
  )
    .bind(userId, utcMidnight.getTime())
    .first<{ count: number }>();
  const uploadPromise: Promise<PingUploadRow | null> = input.attachmentId
    ? c.env.DB.prepare(
        `SELECT id, r2_key, thumb_r2_key, thumb_uploaded_at, type, duration_ms,
                blur_hash, status, ping_id, expires_at
         FROM ping_uploads
         WHERE id = ? AND owner_id = ?
         LIMIT 1`
      )
        .bind(input.attachmentId, userId)
        .first<PingUploadRow>()
    : Promise.resolve(null);
  const audiencePromise = (async (): Promise<
    { ok: true; ids: string[] } | { ok: false; response: Response }
  > => {
    if (input.audienceType === "friends") {
      const ids = await acceptedFriendIds(c.env, userId);
      if (ids.length > MAX_AUDIENCE_SIZE) {
        return {
          ok: false,
          response: ApiResponse.unprocessable(
            c,
            "Pings can be shared with at most 100 friends; choose selected users instead"
          )
        };
      }
      return { ok: true, ids };
    }
    const placeholders = selectedIds.map(() => "?").join(", ");
    const accepted = await c.env.DB.prepare(
      `SELECT f.friend_id AS user_id
       FROM friendships f
       INNER JOIN friendships reciprocal
         ON reciprocal.user_id = f.friend_id AND reciprocal.friend_id = f.user_id
       WHERE f.user_id = ? AND f.friend_id IN (${placeholders})
         AND NOT EXISTS (
           SELECT 1 FROM blocks b
           WHERE (b.blocker_id = f.user_id AND b.blocked_id = f.friend_id)
              OR (b.blocker_id = f.friend_id AND b.blocked_id = f.user_id)
         )`
    )
      .bind(userId, ...selectedIds)
      .all<{ user_id: string }>();
    const acceptedIds = new Set((accepted.results ?? []).map((row) => row.user_id));
    if (selectedIds.some((id) => !acceptedIds.has(id))) {
      return {
        ok: false,
        response: ApiResponse.unprocessable(
          c,
          "Every selected recipient must be an accepted, unblocked friend"
        )
      };
    }
    return { ok: true, ids: selectedIds };
  })();

  const [dailyCount, audienceResult, upload] = await Promise.all([
    dailyCountPromise,
    audiencePromise,
    uploadPromise
  ]);
  if ((dailyCount?.count ?? 0) >= MAX_DAILY_PINGS) {
    return ApiResponse.Error(c, "You have reached the 30 pings per day limit", 429);
  }
  if (!audienceResult.ok) return audienceResult.response;
  const audienceIds = audienceResult.ids;
  if (audienceIds.length === 0) {
    return ApiResponse.unprocessable(c, "A ping needs at least one eligible recipient");
  }

  if (input.attachmentId) {
    if (
      !upload ||
      upload.status !== "uploaded" ||
      upload.ping_id !== null ||
      upload.expires_at <= now ||
      upload.type !== input.type
    ) {
      return ApiResponse.unprocessable(c, "Uploaded media is unavailable or does not match the ping");
    }
    if (
      (input.type === "video" || input.type === "voice") &&
      (!upload.duration_ms || upload.duration_ms > MAX_MEDIA_DURATION_MS)
    ) {
      return ApiResponse.unprocessable(c, "Video and voice pings must be 15 seconds or shorter");
    }
  }

  const pingId = crypto.randomUUID();
  const expiresAt = now + input.durationHours * 60 * 60 * 1000;
  const thumbnailKey =
    input.type === "image"
      ? upload?.thumb_uploaded_at
        ? upload.thumb_r2_key
        : null
      : input.type === "video" && upload?.thumb_uploaded_at
        ? upload.thumb_r2_key
        : null;
  const statements: D1PreparedStatement[] = [];
  if (upload) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO pings
           (id, owner_id, type, body, bg, attachment_id, thumb_key,
            audience_type, circle_id, created_at, expires_at)
         SELECT ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, ?, ?
         WHERE EXISTS (
           SELECT 1 FROM ping_uploads
           WHERE id = ? AND owner_id = ? AND status = 'uploaded'
             AND ping_id IS NULL AND expires_at > ?
         )
           AND (
             SELECT COUNT(*) FROM ping_creation_events
             WHERE owner_id = ? AND created_at >= ?
           ) < ?`
      ).bind(
        pingId,
        userId,
        input.type,
        upload.id,
        thumbnailKey,
        input.audienceType,
        now,
        expiresAt,
        upload.id,
        userId,
        now,
        userId,
        utcMidnight.getTime(),
        MAX_DAILY_PINGS
      ),
      c.env.DB.prepare(
        `UPDATE ping_uploads SET ping_id = ?, expires_at = ?
         WHERE id = ? AND owner_id = ? AND status = 'uploaded'
           AND ping_id IS NULL AND expires_at > ?
           AND EXISTS (SELECT 1 FROM pings WHERE id = ?)`
      ).bind(pingId, expiresAt, upload.id, userId, now, pingId)
    );
  } else {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO pings
           (id, owner_id, type, body, bg, attachment_id, thumb_key,
            audience_type, circle_id, created_at, expires_at)
         SELECT ?, ?, 'text', ?, ?, NULL, NULL, ?, NULL, ?, ?
         WHERE (
           SELECT COUNT(*) FROM ping_creation_events
           WHERE owner_id = ? AND created_at >= ?
         ) < ?`
      ).bind(
        pingId,
        userId,
        input.body!.trim(),
        input.bg!,
        input.audienceType,
        now,
        expiresAt,
        userId,
        utcMidnight.getTime(),
        MAX_DAILY_PINGS
      )
    );
  }
  statements.push(
    c.env.DB.prepare(
      `INSERT INTO ping_creation_events (ping_id, owner_id, created_at)
       SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM pings WHERE id = ?)`
    ).bind(pingId, userId, now, pingId)
  );
  for (const recipientId of audienceIds) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO ping_audience (ping_id, user_id)
         SELECT ?, ? WHERE EXISTS (SELECT 1 FROM pings WHERE id = ?)`
      ).bind(pingId, recipientId, pingId)
    );
  }

  let batchResults: Awaited<ReturnType<typeof c.env.DB.batch>>;
  try {
    batchResults = await c.env.DB.batch(statements);
  } catch (error) {
    console.error("Could not create ping", error);
    return ApiResponse.conflict(c, "Ping could not be created; retry with a new upload");
  }
  if ((batchResults[0]?.meta.changes ?? 0) !== 1) {
    // The insert is skipped when the upload was consumed by another request or
    // when a concurrent ping pushed this account to the daily limit. Nothing
    // else in the batch ran because every later statement checks the ping row.
    const afterCount = await c.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM ping_creation_events WHERE owner_id = ? AND created_at >= ?"
    )
      .bind(userId, utcMidnight.getTime())
      .first<{ count: number }>();
    if ((afterCount?.count ?? 0) >= MAX_DAILY_PINGS) {
      return ApiResponse.Error(c, "You have reached the 30 pings per day limit", 429);
    }
    return ApiResponse.conflict(c, "Uploaded media is unavailable; retry with a new upload");
  }

  const muted = await c.env.DB.prepare(
    `SELECT user_id FROM ping_mutes
     WHERE owner_id = ? AND user_id IN (${audienceIds.map(() => "?").join(", ")})`
  )
    .bind(userId, ...audienceIds)
    .all<{ user_id: string }>();
  const mutedIds = new Set((muted.results ?? []).map((row) => row.user_id));
  const recipients = audienceIds
    .filter((recipientId) => !mutedIds.has(recipientId))
    .map((recipientId) => ({ userId: recipientId, ownerId: userId, pingId }));

  c.executionCtx.waitUntil(
    publishPingNew(c.env, recipients).catch((error: unknown) => {
      console.error("Could not publish ping.new", { pingId, error });
    })
  );

  const created: PingRow = {
    id: pingId,
    owner_id: userId,
    type: input.type,
    body: input.type === "text" ? input.body!.trim() : null,
    bg: input.type === "text" ? input.bg! : null,
    attachment_id: upload?.id ?? null,
    thumb_key: thumbnailKey,
    audience_type: input.audienceType,
    circle_id: null,
    created_at: now,
    expires_at: expiresAt,
    deleted_at: null,
    duration_ms: upload?.duration_ms ?? null,
    blur_hash: upload?.blur_hash ?? null
  };
  return ApiResponse.created(c, "Ping created", publicPing(created));
});

pingRoutes.get("/:pingId", async (c) => {
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), c.get("userId"));
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  return ApiResponse.ok(c, "Ping retrieved", publicPing(ping));
});

pingRoutes.get("/:pingId/viewers", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  if (ping.owner_id !== userId) return ApiResponse.forbidden(c, "Only the owner can view ping viewers");

  const { results = [] } = await c.env.DB.prepare(
    `SELECT v.viewer_id, v.viewed_at, u.first_name, u.last_name,
            un.username, profile.avatar_key
     FROM ping_views v
     INNER JOIN users u ON u.id = v.viewer_id
     LEFT JOIN usernames un ON un.user_id = u.id
     LEFT JOIN profiles profile ON profile.user_id = u.id
     WHERE v.ping_id = ?
     ORDER BY v.viewed_at DESC`
  )
    .bind(ping.id)
    .all<{
      viewer_id: string;
      viewed_at: number;
      first_name: string;
      last_name: string;
      username: string | null;
      avatar_key: string | null;
    }>();

  return ApiResponse.ok(
    c,
    "Ping viewers retrieved",
    results.map((viewer) => ({
      id: viewer.viewer_id,
      firstName: viewer.first_name,
      lastName: viewer.last_name,
      username: viewer.username,
      avatarUrl: viewer.avatar_key
        ? `/api/avatars/${encodeURIComponent(viewer.avatar_key)}`
        : null,
      viewedAt: viewer.viewed_at
    }))
  );
});

pingRoutes.post("/:pingId/view", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  if (ping.owner_id === userId) {
    return ApiResponse.ok(c, "Owner views are not counted", { viewed: false });
  }

  await c.env.DB.prepare(
    "INSERT INTO ping_views (ping_id, viewer_id, viewed_at) VALUES (?, ?, ?) ON CONFLICT(ping_id, viewer_id) DO NOTHING"
  )
    .bind(ping.id, userId, Date.now())
    .run();
  return ApiResponse.ok(c, "Ping marked as viewed", { viewed: true });
});

pingRoutes.get("/:pingId/media", async (c) => {
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), c.get("userId"));
  if (!ping || !ping.attachment_id || !ping.r2_key || !ping.mime_type) {
    return ApiResponse.notFound(c, "Ping media not found");
  }
  const rangeHeader = c.req.header("Range");
  if (rangeHeader && !/^bytes=(?:\d+-\d*|-\d+)$/i.test(rangeHeader)) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${ping.size_bytes ?? 0}` }
    });
  }
  let object: R2ObjectBody | R2Object | null;
  try {
    object = await c.env.PINGS.get(
      ping.r2_key,
      rangeHeader ? { range: c.req.raw.headers } : undefined
    );
  } catch (error) {
    if (error instanceof Error && error.message.endsWith("(10039)")) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${ping.size_bytes ?? 0}` }
      });
    }
    throw error;
  }
  if (!object || !("body" in object) || !object.body) {
    return ApiResponse.notFound(c, "Ping media not found");
  }

  const headers = new Headers();
  headers.set("Content-Type", ping.mime_type);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Accept-Ranges", "bytes");
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", ping.mime_type);
  headers.set("Cache-Control", "private, no-store");
  const range = rangeHeader ? object.range : null;
  let offset = 0;
  let length = object.size;
  if (range && "suffix" in range) {
    length = Math.min(range.suffix, object.size);
    offset = object.size - length;
  } else if (range) {
    offset = range.offset ?? 0;
    length = range.length ?? Math.max(0, object.size - offset);
  }
  headers.set("Content-Length", String(length));
  if (rangeHeader && range) {
    headers.set(
      "Content-Range",
      `bytes ${offset}-${offset + length - 1}/${object.size}`
    );
  }
  return new Response(object.body, {
    status: rangeHeader && range ? 206 : 200,
    headers
  });
});

pingRoutes.get("/:pingId/thumbnail", async (c) => {
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), c.get("userId"));
  if (!ping || !ping.thumb_key) {
    return ApiResponse.notFound(c, "Ping thumbnail not found");
  }
  const object = await c.env.PINGS.get(ping.thumb_key);
  if (!object) return ApiResponse.notFound(c, "Ping thumbnail not found");
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "private, no-store");
  return new Response(object.body, { headers });
});

pingRoutes.put("/:pingId/reaction", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  if (ping.owner_id === userId) {
    return ApiResponse.forbidden(c, "You cannot react to your own ping");
  }
  const body = await c.req.json().catch(() => null);
  const parsed = reactionSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Choose one of the supported ping reactions", parsed.error.issues);
  }

  await c.env.DB.prepare(
    `INSERT INTO ping_reactions (ping_id, user_id, emoji, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(ping_id, user_id)
     DO UPDATE SET emoji = excluded.emoji, created_at = excluded.created_at`
  )
    .bind(ping.id, userId, parsed.data.emoji, Date.now())
    .run();
  c.executionCtx.waitUntil(
    publishPingReaction(c.env, ping.owner_id, {
      pingId: ping.id,
      userId,
      emoji: parsed.data.emoji
    }).catch((error: unknown) => {
      console.error("Could not publish ping.reaction", { pingId: ping.id, error });
    })
  );
  return ApiResponse.ok(c, "Ping reaction saved", { emoji: parsed.data.emoji });
});

pingRoutes.delete("/:pingId/reaction", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  await c.env.DB.prepare(
    "DELETE FROM ping_reactions WHERE ping_id = ? AND user_id = ?"
  )
    .bind(ping.id, userId)
    .run();
  return ApiResponse.ok(c, "Ping reaction removed");
});

pingRoutes.post("/:pingId/reply", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  if (ping.owner_id === userId) {
    return ApiResponse.forbidden(c, "You cannot reply to your own ping");
  }
  const body = await c.req.json().catch(() => null);
  const parsed = replySchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid ping reply", parsed.error.issues);
  }

  const conversation = await ensureDirectConversation(
    c.env,
    userId,
    ping.owner_id,
    Date.now()
  );
  const result = await c.env.CHAT_ROOMS.getByName(conversation.id).sendMessage({
    userId,
    clientMessageId: parsed.data.clientMessageId,
    text: parsed.data.text,
    type: "ping_reply",
    pingId: ping.id
  });
  return ApiResponse.created(c, "Ping reply sent", result.message);
});

pingRoutes.delete("/:pingId", async (c) => {
  const userId = c.get("userId");
  const pingId = c.req.param("pingId");
  const ping = await c.env.DB.prepare(
    `SELECT p.id, p.owner_id, p.attachment_id, u.r2_key, u.thumb_r2_key
     FROM pings p
     LEFT JOIN ping_uploads u ON u.id = p.attachment_id AND u.ping_id = p.id
     WHERE p.id = ? AND p.owner_id = ? AND p.deleted_at IS NULL
     LIMIT 1`
  )
    .bind(pingId, userId)
    .first<{
      id: string;
      owner_id: string;
      attachment_id: string | null;
      r2_key: string | null;
      thumb_r2_key: string | null;
    }>();
  if (!ping) return ApiResponse.notFound(c, "Ping not found");

  const now = Date.now();
  await c.env.DB.prepare("UPDATE pings SET deleted_at = ? WHERE id = ?")
    .bind(now, ping.id)
    .run();
  const objectKeys = [ping.r2_key, ping.thumb_r2_key].filter(
    (key): key is string => key !== null
  );
  if (objectKeys.length > 0) {
    try {
      await Promise.all(objectKeys.map((key) => c.env.PINGS.delete(key)));
    } catch (error) {
      console.error("Could not remove deleted ping media", { pingId: ping.id, error });
      return ApiResponse.Error(c, "Ping is hidden but its media cleanup will retry");
    }
  }
  await c.env.DB.prepare("DELETE FROM pings WHERE id = ?").bind(ping.id).run();
  return ApiResponse.ok(c, "Ping deleted");
});

pingRoutes.put("/mutes/:ownerId", async (c) => {
  const userId = c.get("userId");
  const ownerId = c.req.param("ownerId");
  if (ownerId === userId) return ApiResponse.badRequest(c, "You cannot mute your own pings");
  const friendship = await c.env.DB.prepare(
    `SELECT 1 AS accepted
     FROM friendships f
     INNER JOIN friendships reciprocal
       ON reciprocal.user_id = f.friend_id AND reciprocal.friend_id = f.user_id
     WHERE f.user_id = ? AND f.friend_id = ?
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = f.user_id AND b.blocked_id = f.friend_id)
            OR (b.blocker_id = f.friend_id AND b.blocked_id = f.user_id)
       )
     LIMIT 1`
  )
    .bind(userId, ownerId)
    .first();
  if (!friendship) return ApiResponse.notFound(c, "Friend not found");

  await c.env.DB.prepare(
    "INSERT INTO ping_mutes (user_id, owner_id, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id, owner_id) DO NOTHING"
  )
    .bind(userId, ownerId, Date.now())
    .run();
  return ApiResponse.ok(c, "Friend's pings muted", { muted: true });
});

pingRoutes.delete("/mutes/:ownerId", async (c) => {
  await c.env.DB.prepare(
    "DELETE FROM ping_mutes WHERE user_id = ? AND owner_id = ?"
  )
    .bind(c.get("userId"), c.req.param("ownerId"))
    .run();
  return ApiResponse.ok(c, "Friend's ping mute removed", { muted: false });
});

pingRoutes.post("/:pingId/report", async (c) => {
  const userId = c.get("userId");
  const ping = await getAccessiblePing(c.env, c.req.param("pingId"), userId);
  if (!ping) return ApiResponse.notFound(c, "Ping not found");
  if (ping.owner_id === userId) return ApiResponse.badRequest(c, "You cannot report your own ping");
  const body = await c.req.json().catch(() => null);
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Enter a short report reason", parsed.error.issues);
  }

  await c.env.DB.prepare(
    `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, created_at)
     VALUES (?, ?, 'ping', ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), userId, ping.id, parsed.data.reason, Date.now())
    .run();
  return ApiResponse.created(c, "Ping reported");
});

async function ensureDirectConversation(
  env: AppEnv["Bindings"],
  firstUserId: string,
  secondUserId: string,
  now: number
): Promise<{ id: string }> {
  const [first, second] = [firstUserId, secondUserId].sort();
  const directKey = JSON.stringify([first, second]);
  await env.DB.prepare(
    `INSERT INTO chat_conversations (id, direct_key, created_by, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(direct_key) DO NOTHING`
  )
    .bind(crypto.randomUUID(), directKey, firstUserId, now)
    .run();
  const conversation = await env.DB.prepare(
    "SELECT id FROM chat_conversations WHERE direct_key = ? LIMIT 1"
  )
    .bind(directKey)
    .first<{ id: string }>();
  if (!conversation) throw new Error("Could not create ping reply conversation");

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO chat_participants (conversation_id, user_id, joined_at)
       VALUES (?, ?, ?)
       ON CONFLICT(conversation_id, user_id) DO NOTHING`
    ).bind(conversation.id, first, now),
    env.DB.prepare(
      `INSERT INTO chat_participants (conversation_id, user_id, joined_at)
       VALUES (?, ?, ?)
       ON CONFLICT(conversation_id, user_id) DO NOTHING`
    ).bind(conversation.id, second, now)
  ]);
  return conversation;
}

function parseFormInteger(value: string | File | (string | File)[] | undefined): number | null {
  if (typeof value !== "string" || !/^\d{1,5}$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 8192
    ? number
    : null;
}
