import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { appReleasesTable } from "../db/schema";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";

export const appReleaseRoutes = new Hono<AppEnv>();

appReleaseRoutes.get("/version", async (c) => {
  if (c.req.query("channel") !== "sideload") {
    return ApiResponse.badRequest(c, "The sideload channel is required");
  }

  const [release] = await c.get("db")
    .select()
    .from(appReleasesTable)
    .where(eq(appReleasesTable.is_active, 1))
    .orderBy(desc(appReleasesTable.version_code))
    .limit(1);

  if (!release) return ApiResponse.notFound(c, "No active sideload release");

  const etag = `"${release.version_code}-${release.sha256}"`;
  if (matchesEtag(c.req.header("If-None-Match"), etag)) {
    return c.body(null, 304, { ETag: etag, "Cache-Control": "no-cache" });
  }

  return c.json({
    success: true,
    message: "Latest sideload release",
    statusCode: 200,
    data: {
      latestVersionCode: release.version_code,
      versionName: release.version_name,
      minSupportedVersionCode: release.min_supported_version_code,
      apkUrl: new URL(`/app/releases/${release.id}/apk`, c.req.url).toString(),
      sha256: release.sha256,
      sizeBytes: release.size_bytes,
      notes: JSON.parse(release.notes) as string[]
    }
  }, 200, { ETag: etag, "Cache-Control": "no-cache" });
});

appReleaseRoutes.get("/releases/:id/apk", async (c) => {
  const [release] = await c.get("db")
    .select({
      apkKey: appReleasesTable.apk_key,
      sha256: appReleasesTable.sha256,
      sizeBytes: appReleasesTable.size_bytes
    })
    .from(appReleasesTable)
    .where(and(
      eq(appReleasesTable.id, c.req.param("id")),
      eq(appReleasesTable.is_active, 1)
    ))
    .limit(1);

  if (!release) return ApiResponse.notFound(c, "Release not found");

  const etag = `"${release.sha256}"`;
  if (matchesEtag(c.req.header("If-None-Match"), etag)) {
    return c.body(null, 304, { ETag: etag });
  }

  const object = await c.env.APP_RELEASES.get(release.apkKey);
  if (!object || object.size !== release.sizeBytes) {
    return ApiResponse.notFound(c, "Release APK not found");
  }

  return c.body(object.body, 200, {
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Length": String(object.size),
    "Content-Disposition": `attachment; filename="pinglet-${c.req.param("id")}.apk"`,
    "Cache-Control": "public, max-age=31536000, immutable",
    ETag: etag
  });
});

function matchesEtag(header: string | undefined, etag: string): boolean {
  return header?.split(",").some((value) => {
    const candidate = value.trim();
    return candidate === "*" || candidate === etag || candidate === `W/${etag}`;
  }) ?? false;
}
