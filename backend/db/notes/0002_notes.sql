-- 0002_notes.sql
-- Notes feature migration for Cloudflare D1 (SQLite).
--
-- Applies on top of 0001_init.sql. Every change to `notes` is an additive
-- ALTER TABLE ADD COLUMN, so no table rebuild is required. SQLite cannot add
-- table-level CHECK constraints through ALTER, so the cross-column invariants
-- (checklist JSON shape, trash timestamp pairing, row-size headroom) are
-- enforced with triggers.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- 1. Upgrade the existing notes table
-- ---------------------------------------------------------------------------

-- Distinguishes plain text from the JSON checklist body.
ALTER TABLE notes ADD COLUMN content_type TEXT NOT NULL DEFAULT 'text'
  CHECK (content_type IN ('text', 'checklist'));

-- Small, denormalised card text so the 3-column grid never loads full bodies.
ALTER TABLE notes ADD COLUMN preview TEXT NOT NULL DEFAULT ''
  CHECK (length(preview) <= 500);

-- Palette key, not a free-form colour, so the client and DB agree on values.
ALTER TABLE notes ADD COLUMN color TEXT NOT NULL DEFAULT 'default'
  CHECK (color IN ('default', 'yellow', 'green', 'blue', 'pink', 'purple'));

-- Optimistic concurrency token. Every accepted edit increments it by one.
ALTER TABLE notes ADD COLUMN version INTEGER NOT NULL DEFAULT 1
  CHECK (version >= 1);

-- Soft-delete marker. NULL means the note is live.
ALTER TABLE notes ADD COLUMN trashed_at INTEGER;

-- Absolute deadline (trashed_at + 30 days) so the purge job needs no date maths.
ALTER TABLE notes ADD COLUMN purge_after INTEGER;

-- Plain text extracted from title + body (including checklist item text).
-- The app writes it in the same statement as body; FTS indexes this column
-- instead of raw JSON so keys such as "items" and "checked" are not searchable.
ALTER TABLE notes ADD COLUMN search_text TEXT NOT NULL DEFAULT '';

-- Who made the last accepted edit; useful for shared edit notes.
ALTER TABLE notes ADD COLUMN last_edited_by TEXT
  REFERENCES user(id) ON DELETE SET NULL;

-- Backfill the derived columns for notes that existed before this migration.
UPDATE notes
SET preview = substr(
  trim(COALESCE(title, '') || CASE WHEN body = '' THEN '' ELSE ' ' || body END),
  1,
  500
)
WHERE preview = '';

UPDATE notes
SET search_text = trim(COALESCE(title, '') || ' ' || COALESCE(body, ''))
WHERE search_text = '';

-- Serves the trash purge sweep: WHERE purge_after <= ?.
CREATE INDEX idx_notes_purge ON notes(purge_after)
  WHERE purge_after IS NOT NULL;

-- A checklist body must be JSON of the form {"items":[{...}, ...]}.
CREATE TRIGGER notes_checklist_shape_insert
BEFORE INSERT ON notes
WHEN NEW.content_type = 'checklist'
  AND (
    json_valid(NEW.body) = 0
    OR COALESCE(json_type(NEW.body, '$.items'), '') <> 'array'
  )
BEGIN
  SELECT RAISE(ABORT, 'notes_checklist_shape');
END;

CREATE TRIGGER notes_checklist_shape_update
BEFORE UPDATE OF content_type, body ON notes
WHEN NEW.content_type = 'checklist'
  AND (
    json_valid(NEW.body) = 0
    OR COALESCE(json_type(NEW.body, '$.items'), '') <> 'array'
  )
BEGIN
  SELECT RAISE(ABORT, 'notes_checklist_shape');
END;

-- trashed_at and purge_after must be set together, and purge must follow trash.
CREATE TRIGGER notes_trash_pair_insert
BEFORE INSERT ON notes
WHEN (NEW.trashed_at IS NULL) <> (NEW.purge_after IS NULL)
  OR (NEW.purge_after IS NOT NULL AND NEW.purge_after <= NEW.trashed_at)
BEGIN
  SELECT RAISE(ABORT, 'notes_trash_pair');
END;

CREATE TRIGGER notes_trash_pair_update
BEFORE UPDATE OF trashed_at, purge_after ON notes
WHEN (NEW.trashed_at IS NULL) <> (NEW.purge_after IS NULL)
  OR (NEW.purge_after IS NOT NULL AND NEW.purge_after <= NEW.trashed_at)
BEGIN
  SELECT RAISE(ABORT, 'notes_trash_pair');
END;

-- Keep individual rows comfortably below D1's 2 MiB per-row limit. The limit
-- applies to the whole row, so 1 MiB of note payload leaves room for indexes
-- and the remaining columns.
CREATE TRIGGER notes_row_size_insert
BEFORE INSERT ON notes
WHEN length(CAST(NEW.body AS BLOB))
   + length(CAST(NEW.preview AS BLOB))
   + length(CAST(NEW.search_text AS BLOB)) > 1048576
BEGIN
  SELECT RAISE(ABORT, 'notes_row_too_large');
END;

CREATE TRIGGER notes_row_size_update
BEFORE UPDATE OF body, preview, search_text ON notes
WHEN length(CAST(NEW.body AS BLOB))
   + length(CAST(NEW.preview AS BLOB))
   + length(CAST(NEW.search_text AS BLOB)) > 1048576
BEGIN
  SELECT RAISE(ABORT, 'notes_row_too_large');
END;

-- ---------------------------------------------------------------------------
-- 2. note_attachments: images/files attached to a note
-- ---------------------------------------------------------------------------

CREATE TABLE note_attachments (
  -- The note whose card/editor owns the attachment.
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  -- The R2-backed attachment row; bytes never live in D1.
  attachment_id TEXT NOT NULL REFERENCES attachments(id) ON DELETE CASCADE,
  -- Display order inside the note; gaps are allowed so reordering is cheap.
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at INTEGER NOT NULL,
  -- Prevents the same attachment being linked to a note twice.
  PRIMARY KEY (note_id, attachment_id)
);

-- Serves orphan cleanup: has this attachment any remaining note reference?
CREATE INDEX idx_note_attachments_attachment
  ON note_attachments(attachment_id);

-- Serves loading a note's images in display order.
CREATE INDEX idx_note_attachments_order
  ON note_attachments(note_id, sort_order, attachment_id);

-- Enforce the product cap in the database as a backstop; the app should also
-- reject the 11th upload before spending R2 bandwidth.
CREATE TRIGGER note_attachments_max_10
BEFORE INSERT ON note_attachments
WHEN (
  SELECT COUNT(*) FROM note_attachments WHERE note_id = NEW.note_id
) >= 10
BEGIN
  SELECT RAISE(ABORT, 'note_attachments_limit');
END;

-- ---------------------------------------------------------------------------
-- 3. note_shares: one effective grant per recipient
-- ---------------------------------------------------------------------------

CREATE TABLE note_shares (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  -- Recipient. The owner is never stored here because ownership is implicit.
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  -- 'view' can read; 'edit' can save new versions.
  permission TEXT NOT NULL CHECK (permission IN ('view', 'edit')),
  -- Provenance of the latest grant: direct friend share or a chat share.
  source TEXT NOT NULL CHECK (source IN ('direct', 'chat')),
  -- Set for chat shares. ON DELETE SET NULL keeps the grant if the chat is
  -- removed later; the note can still be revoked explicitly.
  source_chat_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
  -- Only the owner may share; enforced by trigger below.
  shared_by TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  -- Bumped on permission/source/revocation changes; feeds the sync query.
  updated_at INTEGER NOT NULL,
  -- NULL until the recipient opens the note; drives the "new" dot.
  seen_at INTEGER,
  -- Recipient removed it from their own list; access is retained.
  hidden_at INTEGER,
  -- Owner removed this person; the row is kept as a sync tombstone.
  revoked_at INTEGER,
  PRIMARY KEY (note_id, user_id),
  CHECK (user_id <> shared_by)
);

-- Serves the recipient's grid and sync reads ordered by change time.
CREATE INDEX idx_note_shares_user_updated
  ON note_shares(user_id, updated_at DESC);

-- Serves owner-side recipient enumeration, revocation and purge tombstones.
CREATE INDEX idx_note_shares_note
  ON note_shares(note_id, revoked_at);

-- Narrow partial index for the unseen badge.
CREATE INDEX idx_note_shares_unseen
  ON note_shares(user_id, note_id)
  WHERE seen_at IS NULL AND hidden_at IS NULL AND revoked_at IS NULL;

-- ---------------------------------------------------------------------------
-- 4. note_pins: pin state belongs to the viewer, not the note
-- ---------------------------------------------------------------------------

CREATE TABLE note_pins (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  pinned_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, note_id)
);

-- The PK covers "pins for this viewer"; this index covers cascades and cleanup.
CREATE INDEX idx_note_pins_note ON note_pins(note_id);

-- ---------------------------------------------------------------------------
-- 5. note_tombstones: tell offline clients that a note was purged
-- ---------------------------------------------------------------------------

CREATE TABLE note_tombstones (
  -- Deliberately no FK to notes: the note row is gone by design.
  note_id TEXT NOT NULL,
  -- Each user who had access gets their own tombstone.
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  deleted_at INTEGER NOT NULL,
  PRIMARY KEY (note_id, user_id)
);

-- Serves the "deleted since ?t" branch of the sync query.
CREATE INDEX idx_note_tombstones_sync
  ON note_tombstones(user_id, deleted_at DESC);

-- ---------------------------------------------------------------------------
-- 6. r2_deletions: outbox so DB and R2 deletion cannot drift
-- ---------------------------------------------------------------------------

CREATE TABLE r2_deletions (
  r2_key TEXT PRIMARY KEY NOT NULL,
  queued_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT
);

-- Serves the cleanup worker's oldest-first queue scan.
CREATE INDEX idx_r2_deletions_queue ON r2_deletions(queued_at);

-- ---------------------------------------------------------------------------
-- 7. Chat messages of type 'note' point at the note they shared
-- ---------------------------------------------------------------------------

ALTER TABLE messages ADD COLUMN note_id TEXT
  REFERENCES notes(id) ON DELETE SET NULL;

-- Serves "which message shared this note?" and note deletion lookups.
CREATE INDEX idx_messages_note ON messages(note_id)
  WHERE note_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 8. Share triggers (defence in depth; the app still authorises the caller)
-- ---------------------------------------------------------------------------

CREATE TRIGGER note_shares_owner_only_insert
BEFORE INSERT ON note_shares
WHEN NEW.shared_by IS NOT (SELECT owner_id FROM notes WHERE id = NEW.note_id)
BEGIN
  SELECT RAISE(ABORT, 'note_shares_owner_only');
END;

CREATE TRIGGER note_shares_owner_only_update
BEFORE UPDATE OF note_id, user_id, shared_by ON note_shares
WHEN NEW.shared_by IS NOT (SELECT owner_id FROM notes WHERE id = NEW.note_id)
BEGIN
  SELECT RAISE(ABORT, 'note_shares_owner_only');
END;

-- Direct shares require an accepted friendship. Chat shares are intentionally
-- exempt: every member of the destination chat gets access.
CREATE TRIGGER note_shares_friends_only_insert
BEFORE INSERT ON note_shares
WHEN NEW.source = 'direct'
  AND NOT EXISTS (
    SELECT 1
    FROM friendships f
    WHERE f.status = 'accepted'
      AND (
        (f.user_id = NEW.shared_by AND f.friend_id = NEW.user_id)
        OR (f.user_id = NEW.user_id AND f.friend_id = NEW.shared_by)
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'note_shares_friends_only');
END;

CREATE TRIGGER note_shares_friends_only_update
BEFORE UPDATE OF user_id, source ON note_shares
WHEN NEW.source = 'direct'
  AND NOT EXISTS (
    SELECT 1
    FROM friendships f
    WHERE f.status = 'accepted'
      AND (
        (f.user_id = NEW.shared_by AND f.friend_id = NEW.user_id)
        OR (f.user_id = NEW.user_id AND f.friend_id = NEW.shared_by)
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'note_shares_friends_only');
END;

-- Losing access (revoked) or hiding a note also removes the viewer's pin.
CREATE TRIGGER note_shares_unpin_on_lose
AFTER UPDATE OF revoked_at, hidden_at ON note_shares
WHEN NEW.revoked_at IS NOT NULL OR NEW.hidden_at IS NOT NULL
BEGIN
  DELETE FROM note_pins
  WHERE user_id = NEW.user_id AND note_id = NEW.note_id;
END;

-- ---------------------------------------------------------------------------
-- 9. Full-text search
-- ---------------------------------------------------------------------------
-- FTS5 is a single server-side index. It is never exposed to clients; the
-- search query joins accessible notes, so a user can only see rows they own or
-- that are shared with them. The UNINDEXED note_id lets results join back to
-- notes without relying on rowids.
CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED,
  title,
  search_text,
  tokenize = 'unicode61 remove_diacritics 2'
);

INSERT INTO notes_fts(rowid, note_id, title, search_text)
SELECT rowid, id, COALESCE(title, ''), search_text FROM notes;

CREATE TRIGGER notes_fts_ai
AFTER INSERT ON notes
BEGIN
  INSERT INTO notes_fts(rowid, note_id, title, search_text)
  VALUES (NEW.rowid, NEW.id, COALESCE(NEW.title, ''), NEW.search_text);
END;

CREATE TRIGGER notes_fts_au
AFTER UPDATE OF title, search_text ON notes
BEGIN
  DELETE FROM notes_fts WHERE rowid = OLD.rowid;
  INSERT INTO notes_fts(rowid, note_id, title, search_text)
  VALUES (NEW.rowid, NEW.id, COALESCE(NEW.title, ''), NEW.search_text);
END;

CREATE TRIGGER notes_fts_ad
AFTER DELETE ON notes
BEGIN
  DELETE FROM notes_fts WHERE rowid = OLD.rowid;
END;
