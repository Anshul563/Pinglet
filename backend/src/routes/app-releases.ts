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
      createdAt: release.created_at,
      notes: JSON.parse(release.notes) as string[]
    }
  }, 200, { ETag: etag, "Cache-Control": "no-cache" });
});

appReleaseRoutes.get("/releases/:id/apk", async (c) => {
  const [release] = await c.get("db")
    .select({
      apkKey: appReleasesTable.apk_key,
      sourceUrl: appReleasesTable.source_url,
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

  // Link-based releases keep the APK on GitHub; hand the client the signed
  // asset redirect directly instead of proxying large files through the Worker.
  if (release.sourceUrl) {
    return c.redirect(release.sourceUrl, 302);
  }

  const etag = `"${release.sha256}"`;
  if (matchesEtag(c.req.header("If-None-Match"), etag)) {
    return c.body(null, 304, { ETag: etag });
  }

  const rangeHeader = c.req.header("Range");
  let range: { offset: number; length: number } | undefined;
  let contentRange: string | undefined;
  if (rangeHeader) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = Number(match[1]);
      const requestedEnd = match[2]
        ? Number(match[2])
        : release.sizeBytes - 1;
      if (start >= release.sizeBytes || requestedEnd < start) {
        return c.body(null, 416, {
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes */${release.sizeBytes}`
        });
      }
      const end = Math.min(requestedEnd, release.sizeBytes - 1);
      range = { offset: start, length: end - start + 1 };
      contentRange = `bytes ${start}-${end}/${release.sizeBytes}`;
    }
  }

  const object = await c.env.APP_RELEASES.get(
    release.apkKey,
    range ? { range } : undefined
  );
  if (!object || (!range && object.size !== release.sizeBytes)) {
    return ApiResponse.notFound(c, "Release APK not found");
  }

  return c.body(object.body, range ? 206 : 200, {
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Length": String(range ? range.length : object.size),
    "Content-Disposition": `attachment; filename="pinglet-${c.req.param("id")}.apk"`,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    ...(contentRange ? { "Content-Range": contentRange } : {}),
    ETag: etag
  });
});

function matchesEtag(header: string | undefined, etag: string): boolean {
  return header?.split(",").some((value) => {
    const candidate = value.trim();
    return candidate === "*" || candidate === etag || candidate === `W/${etag}`;
  }) ?? false;
}
