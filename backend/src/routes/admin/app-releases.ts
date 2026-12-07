import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { appReleasesTable, usersTable } from "../../db/schema";
import { requireAuth } from "../../middleware/auth";
import type { AppEnv } from "../../types";
import { ApiResponse } from "../../utils/api-response";

export const adminAppReleaseRoutes = new Hono<AppEnv>();

adminAppReleaseRoutes.use("*", requireAuth, async (c, next) => {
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

const CreateReleaseSchema = z.object({
  versionCode: z.number().int().positive().max(2_147_483_647),
  versionName: z.string().trim().min(1).max(64),
  minSupportedVersionCode: z.number().int().nonnegative().max(2_147_483_647),
  sha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
  sizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
  notes: z.array(z.string().trim().min(1).max(500)).max(30).default([])
}).strict();

adminAppReleaseRoutes.get("/", async (c) => {
  const releases = await c.get("db")
    .select()
    .from(appReleasesTable)
    .orderBy(desc(appReleasesTable.version_code));

  const data = await Promise.all(releases.map(async (release) => {
    const object = await c.env.APP_RELEASES.head(release.apk_key);
    return {
      id: release.id,
      versionCode: release.version_code,
      versionName: release.version_name,
      minSupportedVersionCode: release.min_supported_version_code,
      apkKey: release.apk_key,
      sha256: release.sha256,
      sizeBytes: release.size_bytes,
      notes: JSON.parse(release.notes) as string[],
      isActive: release.is_active === 1,
      uploaded: object?.size === release.size_bytes
        && object.customMetadata?.sha256 === release.sha256,
      createdAt: release.created_at
    };
  }));

  return ApiResponse.ok(c, "App releases retrieved", data);
});

adminAppReleaseRoutes.post("/", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = CreateReleaseSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid release details", parsed.error.issues);
  }

  const input = parsed.data;
  if (input.minSupportedVersionCode > input.versionCode) {
    return ApiResponse.unprocessable(
      c,
      "Minimum supported version cannot exceed the release version"
    );
  }

  const db = c.get("db");
  const [existing] = await db
    .select({ id: appReleasesTable.id })
    .from(appReleasesTable)
    .where(eq(appReleasesTable.version_code, input.versionCode))
    .limit(1);
  if (existing) return ApiResponse.conflict(c, "Version code already exists");

  const id = crypto.randomUUID();
  const apkKey = `releases/${input.versionCode}/${id}.apk`;
  const now = Date.now();
  await db.insert(appReleasesTable).values({
    id,
    version_code: input.versionCode,
    version_name: input.versionName,
    min_supported_version_code: input.minSupportedVersionCode,
    apk_key: apkKey,
    sha256: input.sha256.toLowerCase(),
    size_bytes: input.sizeBytes,
    notes: JSON.stringify(input.notes),
    is_active: 0,
    created_at: now
  });

  const uploadUrl = new URL(
    `/api/admin/app/releases/${id}/apk`,
    c.req.url
  ).toString();
  return ApiResponse.created(c, "App release created", {
    id,
    versionCode: input.versionCode,
    apkKey,
    uploadUrl,
    uploadMethod: "PUT",
    uploadHeaders: {
      "Content-Type": "application/vnd.android.package-archive",
      "X-Content-SHA256": input.sha256.toLowerCase()
    }
  });
});

adminAppReleaseRoutes.put("/:id/apk", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const [release] = await db
    .select()
    .from(appReleasesTable)
    .where(eq(appReleasesTable.id, id))
    .limit(1);
  if (!release) return ApiResponse.notFound(c, "Release not found");

  if (c.req.header("Content-Type")?.split(";")[0].trim()
    !== "application/vnd.android.package-archive") {
    return ApiResponse.unprocessable(c, "APK content type is required");
  }
  if (c.req.header("X-Content-SHA256")?.toLowerCase() !== release.sha256) {
    return ApiResponse.unprocessable(c, "Uploaded APK SHA-256 does not match release metadata");
  }

  const contentLength = c.req.header("Content-Length");
  if (contentLength && Number(contentLength) !== release.size_bytes) {
    return ApiResponse.unprocessable(c, "Uploaded APK size does not match release metadata");
  }

  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) {
    return ApiResponse.badRequest(c, "APK body is required");
  }
  if (body.byteLength !== release.size_bytes) {
    return ApiResponse.unprocessable(c, "Uploaded APK size does not match release metadata");
  }

  // Verify the bytes we actually received, not just the client-supplied header,
  // so R2 can only ever hold the APK that the release metadata describes.
  const digest = await crypto.subtle.digest("SHA-256", body);
  const actualSha256 = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  if (actualSha256 !== release.sha256) {
    return ApiResponse.unprocessable(
      c,
      "Uploaded APK SHA-256 does not match release metadata"
    );
  }

  await c.env.APP_RELEASES.put(release.apk_key, body, {
    httpMetadata: { contentType: "application/vnd.android.package-archive" },
    customMetadata: {
      releaseId: release.id,
      sha256: release.sha256,
      versionCode: String(release.version_code)
    }
  });

  const object = await c.env.APP_RELEASES.head(release.apk_key);
  if (
    !object
    || object.size !== release.size_bytes
    || object.customMetadata?.sha256 !== release.sha256
  ) {
    await c.env.APP_RELEASES.delete(release.apk_key);
    return ApiResponse.unprocessable(c, "Uploaded APK could not be stored correctly");
  }

  return ApiResponse.ok(c, "APK uploaded", {
    id: release.id,
    sizeBytes: object.size,
    sha256: release.sha256
  });
});

adminAppReleaseRoutes.post("/:id/activate", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const [release] = await db
    .select()
    .from(appReleasesTable)
    .where(eq(appReleasesTable.id, id))
    .limit(1);
  if (!release) return ApiResponse.notFound(c, "Release not found");

  const object = await c.env.APP_RELEASES.head(release.apk_key);
  if (
    !object
    || object.size !== release.size_bytes
    || object.customMetadata?.sha256 !== release.sha256
  ) {
    return ApiResponse.unprocessable(c, "Upload this release APK before activation");
  }

  await db.update(appReleasesTable)
    .set({ is_active: 1 })
    .where(eq(appReleasesTable.id, id));

  return ApiResponse.ok(c, "App release activated", { id });
});

adminAppReleaseRoutes.post("/:id/deactivate", async (c) => {
  const db = c.get("db");
  const id = c.req.param("id");
  const [release] = await db
    .select({ id: appReleasesTable.id })
    .from(appReleasesTable)
    .where(eq(appReleasesTable.id, id))
    .limit(1);
  if (!release) return ApiResponse.notFound(c, "Release not found");

  await db
    .update(appReleasesTable)
    .set({ is_active: 0 })
    .where(eq(appReleasesTable.id, id));
  return ApiResponse.ok(c, "App release deactivated", {
    id
  });
});
