import type { AppBindings } from "../types";

type ExpiredPing = {
  id: string;
  r2_key: string | null;
  thumb_r2_key: string | null;
};

type ExpiredUpload = {
  id: string;
  r2_key: string;
  thumb_r2_key: string | null;
};

const CLEANUP_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 20;

export async function cleanupExpiredPings(
  env: AppBindings,
  now = Date.now()
): Promise<{ pingsDeleted: number; uploadsDeleted: number; failures: number }> {
  let pingsDeleted = 0;
  let uploadsDeleted = 0;
  let failures = 0;

  for (let batchNumber = 0; batchNumber < MAX_BATCHES_PER_RUN; batchNumber += 1) {
    const { results = [] } = await env.DB
      .prepare(
        `SELECT p.id, u.r2_key, u.thumb_r2_key
         FROM pings p
         LEFT JOIN ping_uploads u ON u.id = p.attachment_id
         WHERE p.expires_at <= ? OR p.deleted_at IS NOT NULL
         ORDER BY p.expires_at, p.id
         LIMIT ?`
      )
      .bind(now, CLEANUP_BATCH_SIZE)
      .all<ExpiredPing>();

    if (results.length === 0) break;

    const objectDeletes = await Promise.allSettled(
      results.map((ping) =>
        Promise.all(
          [ping.r2_key, ping.thumb_r2_key]
            .filter((key): key is string => key !== null)
            .map((key) => env.PINGS.delete(key))
        )
      )
    );
    const deletable = results.filter((_, index) => {
      const result = objectDeletes[index];
      if (result.status === "rejected") {
        failures += 1;
        console.error("Could not remove expired ping media", {
          pingId: results[index].id,
          error: result.reason
        });
        return false;
      }
      return true;
    });

    if (deletable.length === 0) break;

    await env.DB.batch(
      deletable.map((ping) =>
        env.DB.prepare("DELETE FROM pings WHERE id = ?").bind(ping.id)
      )
    );
    pingsDeleted += deletable.length;
  }

  for (let batchNumber = 0; batchNumber < MAX_BATCHES_PER_RUN; batchNumber += 1) {
    const { results = [] } = await env.DB
      .prepare(
        `SELECT id, r2_key, thumb_r2_key
         FROM ping_uploads
         WHERE ping_id IS NULL AND expires_at <= ?
         ORDER BY expires_at, id
         LIMIT ?`
      )
      .bind(now, CLEANUP_BATCH_SIZE)
      .all<ExpiredUpload>();

    if (results.length === 0) break;

    const objectDeletes = await Promise.allSettled(
      results.map((upload) =>
        Promise.all(
          [upload.r2_key, upload.thumb_r2_key]
            .filter((key): key is string => key !== null)
            .map((key) => env.PINGS.delete(key))
        )
      )
    );
    const deletable = results.filter((_, index) => {
      const result = objectDeletes[index];
      if (result.status === "rejected") {
        failures += 1;
        console.error("Could not remove expired ping upload", {
          uploadId: results[index].id,
          error: result.reason
        });
        return false;
      }
      return true;
    });

    if (deletable.length === 0) break;

    await env.DB.batch(
      deletable.map((upload) =>
        env.DB.prepare("DELETE FROM ping_uploads WHERE id = ? AND ping_id IS NULL")
          .bind(upload.id)
      )
    );
    uploadsDeleted += deletable.length;
  }

  const rateLimitEventCutoff = now - 2 * 24 * 60 * 60 * 1000;
  for (let batchNumber = 0; batchNumber < MAX_BATCHES_PER_RUN; batchNumber += 1) {
    const { results = [] } = await env.DB
      .prepare(
        `SELECT ping_id FROM ping_creation_events
         WHERE created_at < ?
         ORDER BY created_at, ping_id
         LIMIT ?`
      )
      .bind(rateLimitEventCutoff, CLEANUP_BATCH_SIZE)
      .all<{ ping_id: string }>();
    if (results.length === 0) break;
    await env.DB.batch(
      results.map((event) =>
        env.DB.prepare("DELETE FROM ping_creation_events WHERE ping_id = ?")
          .bind(event.ping_id)
      )
    );
  }

  return { pingsDeleted, uploadsDeleted, failures };
}
