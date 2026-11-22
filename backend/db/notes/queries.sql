-- queries.sql
-- Prepared D1 statements for the Notes feature.
--
-- Every access-dependent read includes the same predicate:
--   owner_id = :me OR (note_shares.user_id = :me AND revoked_at IS NULL)
-- Bind values are positional `?` placeholders in the order listed above each
-- statement. Never interpolate :me or search text into the SQL string.

-- ===========================================================================
-- 1. Notes grid: owned + shared, active, not hidden; pinned first, newest next.
-- ===========================================================================
-- Keyset pagination: pass cursor_pin/cursor_ts/cursor_id = NULL on the first
-- page; afterwards pass is_pinned, updated_at and id from the last row.
-- Binds:
--   1 me            5 cursor_pin   9 cursor_pin
--   2 me            6 cursor_pin  10 cursor_ts
--   3 me            7 cursor_pin  11 cursor_id
--   4 me            8 cursor_ts   12 limit
WITH visible AS (
  SELECT
    n.id,
    n.preview,
    n.color,
    n.content_type,
    n.updated_at,
    n.version,
    CASE WHEN p.note_id IS NOT NULL THEN 1 ELSE 0 END AS is_pinned,
    CASE WHEN s.note_id IS NOT NULL AND s.seen_at IS NULL THEN 1 ELSE 0 END AS is_new,
    COALESCE(pr.display_name, u.username) AS author_name,
    pr.avatar_key
  FROM notes n
  JOIN user u ON u.id = n.owner_id
  LEFT JOIN profiles pr ON pr.user_id = n.owner_id
  LEFT JOIN note_shares s
    ON s.note_id = n.id
   AND s.user_id = ?
   AND s.revoked_at IS NULL
  LEFT JOIN note_pins p
    ON p.note_id = n.id
   AND p.user_id = ?
  WHERE (n.owner_id = ? OR s.note_id IS NOT NULL)
    AND n.trashed_at IS NULL
    AND (n.owner_id = ? OR s.hidden_at IS NULL)
)
SELECT
  id, preview, color, content_type, updated_at, version,
  is_pinned, is_new, author_name, avatar_key
FROM visible
WHERE ? IS NULL
   OR is_pinned < ?
   OR (is_pinned = ? AND updated_at < ?)
   OR (is_pinned = ? AND updated_at = ? AND id < ?)
ORDER BY is_pinned DESC, updated_at DESC, id DESC
LIMIT ?;

-- ===========================================================================
-- 2. Open a note and mark it seen.
-- Run 2a first, then 2b. A note the caller cannot access returns no row from
-- 2b; a recipient's seen_at is only touched when a live share row exists.
-- ===========================================================================
-- 2a binds: now, note_id, me
UPDATE note_shares
SET seen_at = COALESCE(seen_at, ?)
WHERE note_id = ?
  AND user_id = ?
  AND revoked_at IS NULL;

-- 2b binds: me (owner label), me (share join), note_id, me (access)
SELECT
  n.id,
  n.title,
  n.body,
  n.content_type,
  n.preview,
  n.color,
  n.version,
  n.owner_id,
  n.created_at,
  n.updated_at,
  n.trashed_at,
  n.purge_after,
  COALESCE(pr.display_name, u.username) AS author_name,
  pr.avatar_key,
  CASE WHEN n.owner_id = ? THEN 'owner' ELSE s.permission END AS access,
  s.seen_at,
  s.hidden_at
FROM notes n
JOIN user u ON u.id = n.owner_id
LEFT JOIN profiles pr ON pr.user_id = n.owner_id
LEFT JOIN note_shares s
  ON s.note_id = n.id
 AND s.user_id = ?
 AND s.revoked_at IS NULL
WHERE n.id = ?
  AND (n.owner_id = ? OR s.note_id IS NOT NULL);

-- ===========================================================================
-- 3. Save an edit with optimistic concurrency.
-- 3a succeeds only for the owner or an edit grant, on a live note, when the
-- caller's last-known version matches. It returns the new version.
-- If 3a returns no row, run 3b to distinguish 403 / 404 / 409 / 410.
-- ===========================================================================
-- 3a binds:
--   title, body, content_type, preview, color, search_text, now, me,
--   note_id, expected_version, me, me
UPDATE notes
SET title = ?,
    body = ?,
    content_type = ?,
    preview = ?,
    color = ?,
    search_text = ?,
    version = version + 1,
    updated_at = ?,
    last_edited_by = ?
WHERE id = ?
  AND version = ?
  AND trashed_at IS NULL
  AND (
    owner_id = ?
    OR EXISTS (
      SELECT 1
      FROM note_shares s
      WHERE s.note_id = notes.id
        AND s.user_id = ?
        AND s.permission = 'edit'
        AND s.revoked_at IS NULL
    )
  )
RETURNING version, updated_at;

-- 3b binds: me (owner label), me (share join), note_id
SELECT
  n.version,
  n.trashed_at,
  CASE
    WHEN n.owner_id = ? THEN 'owner'
    WHEN s.permission IS NOT NULL THEN s.permission
    ELSE 'none'
  END AS access
FROM notes n
LEFT JOIN note_shares s
  ON s.note_id = n.id
 AND s.user_id = ?
 AND s.revoked_at IS NULL
WHERE n.id = ?;

-- ===========================================================================
-- 4. Share a note into a chat and post the 'note' message.
-- Execute 4a and 4b in one db.batch() (D1 batches are transactional).
-- Retry safety: reuse the same message id on retries; shares upsert.
-- ===========================================================================
-- 4a binds:
--   note_id, permission, chat_id, owner_id, now, now,
--   chat_id, owner_id, note_id, owner_id, chat_id, owner_id
INSERT INTO note_shares (
  note_id, user_id, permission, source, source_chat_id,
  shared_by, created_at, updated_at
)
SELECT
  ?, cm.user_id, ?, 'chat', ?, ?, ?, ?
FROM conversation_members cm
WHERE cm.conversation_id = ?
  AND cm.user_id <> ?
  AND EXISTS (
    SELECT 1 FROM notes n
    WHERE n.id = ? AND n.owner_id = ? AND n.trashed_at IS NULL
  )
  AND EXISTS (
    SELECT 1 FROM conversation_members sender
    WHERE sender.conversation_id = ? AND sender.user_id = ?
  )
ON CONFLICT(note_id, user_id) DO UPDATE SET
  -- A re-share may raise permission but never silently downgrades an editor.
  permission = CASE
    WHEN note_shares.permission = 'edit' OR excluded.permission = 'edit'
      THEN 'edit'
    ELSE 'view'
  END,
  source = 'chat',
  source_chat_id = excluded.source_chat_id,
  shared_by = excluded.shared_by,
  updated_at = excluded.updated_at,
  hidden_at = NULL,
  seen_at = CASE
    WHEN note_shares.revoked_at IS NOT NULL THEN NULL
    ELSE note_shares.seen_at
  END,
  revoked_at = NULL;

-- 4b binds:
--   message_id, chat_id, owner_id, preview, note_id, now,
--   note_id, owner_id, chat_id, owner_id
INSERT INTO messages (
  id, conversation_id, sender_id, type, body, note_id, created_at
)
SELECT ?, ?, ?, 'note', ?, ?, ?
WHERE EXISTS (
  SELECT 1 FROM notes n
  WHERE n.id = ? AND n.owner_id = ? AND n.trashed_at IS NULL
)
AND EXISTS (
  SELECT 1 FROM conversation_members cm
  WHERE cm.conversation_id = ? AND cm.user_id = ?
)
ON CONFLICT(id) DO NOTHING;

-- ===========================================================================
-- 5. Search accessible notes with FTS5, ranked.
-- The FTS table is server-side only; the access join is the leak barrier.
-- App must quote/sanitise user input before binding it to MATCH.
-- Binds: me, fts_query, me, me, limit
-- ===========================================================================
SELECT
  n.id,
  n.title,
  n.preview,
  n.color,
  n.content_type,
  n.updated_at,
  COALESCE(pr.display_name, u.username) AS author_name,
  pr.avatar_key,
  bm25(notes_fts) AS rank,
  CASE
    WHEN s.note_id IS NOT NULL AND s.seen_at IS NULL THEN 1 ELSE 0
  END AS is_new
FROM notes_fts
JOIN notes n ON n.id = notes_fts.note_id
JOIN user u ON u.id = n.owner_id
LEFT JOIN profiles pr ON pr.user_id = n.owner_id
LEFT JOIN note_shares s
  ON s.note_id = n.id
 AND s.user_id = ?
 AND s.revoked_at IS NULL
WHERE notes_fts MATCH ?
  AND n.trashed_at IS NULL
  AND (n.owner_id = ? OR s.note_id IS NOT NULL)
  AND (n.owner_id = ? OR s.hidden_at IS NULL)
ORDER BY rank, n.updated_at DESC
LIMIT ?;

-- ===========================================================================
-- 6. Sync notes changed since ?t, including revoked and purged ones.
-- Returns metadata only; the client can refetch bodies for active rows.
-- state: owner | shared | revoked | deleted.
-- Binds: me, t, me, t, t, me, t
-- ===========================================================================
SELECT
  n.id AS note_id,
  n.version,
  n.updated_at,
  n.trashed_at,
  n.purge_after,
  'owner' AS state,
  NULL AS permission,
  NULL AS seen_at,
  NULL AS hidden_at,
  NULL AS revoked_at
FROM notes n
WHERE n.owner_id = ?
  AND n.updated_at > ?

UNION ALL

SELECT
  n.id,
  n.version,
  n.updated_at,
  n.trashed_at,
  n.purge_after,
  CASE WHEN s.revoked_at IS NOT NULL THEN 'revoked' ELSE 'shared' END,
  s.permission,
  s.seen_at,
  s.hidden_at,
  s.revoked_at
FROM note_shares s
JOIN notes n ON n.id = s.note_id
WHERE s.user_id = ?
  AND (s.updated_at > ? OR n.updated_at > ?)

UNION ALL

SELECT
  t.note_id,
  0,
  t.deleted_at,
  NULL,
  NULL,
  'deleted',
  NULL,
  NULL,
  NULL,
  t.deleted_at
FROM note_tombstones t
WHERE t.user_id = ?
  AND t.deleted_at > ?;

-- ===========================================================================
-- 7. Unseen count for the Notes tab badge.
-- Binds: me
-- ===========================================================================
SELECT COUNT(*) AS unseen_count
FROM note_shares s
JOIN notes n ON n.id = s.note_id
WHERE s.user_id = ?
  AND s.seen_at IS NULL
  AND s.hidden_at IS NULL
  AND s.revoked_at IS NULL
  AND n.trashed_at IS NULL;

-- ===========================================================================
-- 8. Trash purge job.
-- Run as: 8a (collect keys) -> 8b (tombstones) -> 8c (delete notes) ->
-- 8d (queue + delete orphan attachments) -> R2 worker (8e).
-- Use note-id chunks of <= 50 to stay well under D1's 100 bound params.
-- ===========================================================================
-- 8a binds: now, batch_limit (e.g. 50)
WITH expired AS (
  SELECT id, owner_id
  FROM notes
  WHERE purge_after IS NOT NULL
    AND purge_after <= ?
  ORDER BY purge_after
  LIMIT ?
)
SELECT
  e.id AS note_id,
  e.owner_id,
  na.attachment_id,
  a.r2_key
FROM expired e
LEFT JOIN note_attachments na ON na.note_id = e.id
LEFT JOIN attachments a ON a.id = na.attachment_id;

-- 8b binds: now, note_ids..., now, note_ids...
INSERT INTO note_tombstones (note_id, user_id, deleted_at)
SELECT n.id, n.owner_id, ?
FROM notes n
WHERE n.id IN (?, ?, ?, ?, ?)          -- repeat one ? per note id
ON CONFLICT(note_id, user_id) DO UPDATE SET deleted_at = excluded.deleted_at;

INSERT INTO note_tombstones (note_id, user_id, deleted_at)
SELECT s.note_id, s.user_id, ?
FROM note_shares s
WHERE s.note_id IN (?, ?, ?, ?, ?)     -- repeat one ? per note id
ON CONFLICT(note_id, user_id) DO UPDATE SET deleted_at = excluded.deleted_at;

-- 8c binds: note_ids...
-- Cascades note_attachments, note_shares, note_pins, and messages.note_id.
DELETE FROM notes WHERE id IN (?, ?, ?, ?, ?);

-- 8d binds: now, attachment_ids..., attachment_ids...
-- Only attachments with no remaining note reference are removed; this avoids
-- deleting an R2 object still used by another note.
INSERT INTO r2_deletions (r2_key, queued_at)
SELECT a.r2_key, ?
FROM attachments a
WHERE a.id IN (?, ?, ?, ?, ?)          -- repeat one ? per attachment id
  AND NOT EXISTS (
    SELECT 1 FROM note_attachments na WHERE na.attachment_id = a.id
  )
ON CONFLICT(r2_key) DO NOTHING;

DELETE FROM attachments
WHERE id IN (?, ?, ?, ?, ?)            -- repeat one ? per attachment id
  AND NOT EXISTS (
    SELECT 1 FROM note_attachments na WHERE na.attachment_id = attachments.id
  );

-- 8e R2 cleanup worker:
-- 1. SELECT r2_key FROM r2_deletions ORDER BY queued_at LIMIT ?;
-- 2. delete the object from R2;
-- 3. DELETE FROM r2_deletions WHERE r2_key = ?;
-- On failure: UPDATE r2_deletions
--             SET attempts = attempts + 1, last_error = ? WHERE r2_key = ?;

-- ===========================================================================
-- 9. Delete an account: tombstones -> R2 outbox -> user row -> R2 worker.
-- Run 9a-9c in one db.batch(), then drain r2_deletions. DB commit first is
-- deliberate: a failed R2 delete leaves a retryable outbox row, never a
-- half-deleted account tree.
-- ===========================================================================
-- 9a binds: now, me, me
-- Recipients of the departing user's notes need a tombstone so their devices
-- stop showing the note.
INSERT INTO note_tombstones (note_id, user_id, deleted_at)
SELECT s.note_id, s.user_id, ?
FROM note_shares s
JOIN notes n ON n.id = s.note_id
WHERE n.owner_id = ?
  AND s.user_id <> ?
ON CONFLICT(note_id, user_id) DO UPDATE SET deleted_at = excluded.deleted_at;

-- 9b binds: now, me, now, me
-- Queue only objects the account owns. Collaborator-owned images attached to
-- the departing user's notes stay with the collaborator's attachment rows.
INSERT INTO r2_deletions (r2_key, queued_at)
SELECT a.r2_key, ?
FROM attachments a
WHERE a.owner_id = ?
ON CONFLICT(r2_key) DO NOTHING;

INSERT INTO r2_deletions (r2_key, queued_at)
SELECT p.avatar_key, ?
FROM profiles p
WHERE p.user_id = ?
  AND p.avatar_key IS NOT NULL
ON CONFLICT(r2_key) DO NOTHING;

-- 9c binds: me
-- Cascades notes (and their FTS rows, shares, pins, attachments), profiles,
-- friendships, memberships, shares received/granted and owned attachments.
-- messages.note_id becomes NULL; the chat message itself remains.
DELETE FROM user WHERE id = ?;
