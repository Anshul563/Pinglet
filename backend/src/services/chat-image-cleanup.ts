import type { AppBindings } from "../types";

type StaleImage = {
  id: string;
  r2_key: string;
  message_id: string | null;
  deleted_at: number | null;
};

const CLEANUP_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;
/** A picked image that was uploaded but never attached to a message. */
const ORPHAN_IMAGE_TTL_MS = 24 * 60 * 60 * 1000;
/** A sent image the recipient never opened (for example, a muted chat). */
const UNSEEN_IMAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Keep deleted rows briefly so a retry can still find the R2 key. */
const DELETED_ROW_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Drops chat image objects from R2 when they can no longer be delivered:
 * orphaned uploads, images the recipient ignored for a week, and rows whose
 * object has already been removed. Without this the bucket would grow forever.
 */
export async function cleanupChatImages(
  env: AppBindings,
  now = Date.now()
): Promise<{ objectsDeleted: number; rowsDeleted: number; failures: number }> {
  let objectsDeleted = 0;
  let rowsDeleted = 0;
  let failures = 0;

  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
    const { results = [] } = await env.DB.prepare(
      `SELECT id, r2_key, message_id, deleted_at
       FROM chat_images
       WHERE deleted_at IS NULL
         AND (
           (message_id IS NULL AND created_at <= ?)
           OR (message_id IS NOT NULL AND seen_at IS NULL AND created_at <= ?)
         )
       ORDER BY created_at, id
       LIMIT ?`
    )
      .bind(now - ORPHAN_IMAGE_TTL_MS, now - UNSEEN_IMAGE_TTL_MS, CLEANUP_BATCH_SIZE)
      .all<StaleImage>();

    if (results.length === 0) break;

    const settled = await Promise.allSettled(
      results.map((image) => env.CHAT_IMAGES.delete(image.r2_key))
    );
    const removed: StaleImage[] = [];
    settled.forEach((result, index) => {
      if (result.status === "rejected") {
        failures += 1;
        console.error("Could not remove a stale chat image", {
          imageId: results[index].id,
          error: result.reason
        });
      } else {
        removed.push(results[index]);
      }
    });
    if (removed.length === 0) break;

    objectsDeleted += removed.length;
    const orphanIds = removed.filter((image) => image.message_id === null).map((image) => image.id);
    const sentIds = removed.filter((image) => image.message_id !== null).map((image) => image.id);

    const statements: D1PreparedStatement[] = [];
    if (orphanIds.length > 0) {
      // No message references an orphan, so the row can go immediately.
      statements.push(
        env.DB.prepare(
          `DELETE FROM chat_images WHERE id IN (${orphanIds.map(() => "?").join(", ")})`
        ).bind(...orphanIds)
      );
    }
    if (sentIds.length > 0) {
      statements.push(
        env.DB.prepare(
          `UPDATE chat_images SET deleted_at = ?, seen_at = ?
           WHERE id IN (${sentIds.map(() => "?").join(", ")}) AND deleted_at IS NULL`
        ).bind(now, now, ...sentIds)
      );
    }
    if (statements.length > 0) {
      await env.DB.batch(statements);
      rowsDeleted += orphanIds.length;
    }
  }

  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
    const { results = [] } = await env.DB.prepare(
      `SELECT id, r2_key
       FROM chat_images
       WHERE deleted_at IS NOT NULL AND deleted_at <= ?
       ORDER BY deleted_at, id
       LIMIT ?`
    )
      .bind(now - DELETED_ROW_TTL_MS, CLEANUP_BATCH_SIZE)
      .all<{ id: string; r2_key: string }>();

    if (results.length === 0) break;

    // The object should already be gone, but retry the delete so a failed
    // cleanup cannot leave an object without a row to find it.
    const settled = await Promise.allSettled(
      results.map((image) => env.CHAT_IMAGES.delete(image.r2_key))
    );
    const removable = results.filter((_, index) => {
      const result = settled[index];
      if (result.status === "rejected") {
        failures += 1;
        console.error("Could not remove a deleted chat image", {
          imageId: results[index].id,
          error: result.reason
        });
        return false;
      }
      return true;
    });
    if (removable.length === 0) break;

    await env.DB.batch(
      removable.map((image) =>
        env.DB.prepare("DELETE FROM chat_images WHERE id = ?").bind(image.id)
      )
    );
    rowsDeleted += removable.length;
  }

  return { objectsDeleted, rowsDeleted, failures };
}
