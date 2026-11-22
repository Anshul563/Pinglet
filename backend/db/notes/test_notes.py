#!/usr/bin/env python3
"""Runs 0001 + 0002 + every query in queries.sql against in-memory SQLite."""

from __future__ import annotations

import pathlib
import sqlite3

HERE = pathlib.Path(__file__).parent
NOW = 10_000

A, B, C, D = "u-a", "u-b", "u-c", "u-d"


def section(title: str) -> None:
    print(f"\n{'=' * 78}\n{title}\n{'=' * 78}")


def show(label: str, rows) -> None:
    rows = [dict(r) for r in rows]
    print(f"\n{label}  ({len(rows)} row{'s' if len(rows) != 1 else ''})")
    if not rows:
        print("  <none>")
        return
    for row in rows:
        print("  " + " | ".join(f"{k}={v!r}" for k, v in row.items()))


def error(label: str, sql: str, params=()) -> None:
    try:
        conn.execute(sql, params)
    except sqlite3.DatabaseError as exc:
        print(f"\n{label}\n  rejected: {exc}")
    else:
        print(f"\n{label}\n  UNEXPECTEDLY ACCEPTED")


def q(sql: str, params=()):
    return conn.execute(sql, params).fetchall()


conn = sqlite3.connect(":memory:")
conn.row_factory = sqlite3.Row
conn.isolation_level = None
conn.execute("PRAGMA foreign_keys = ON")

conn.executescript((HERE / "0001_init.sql").read_text())
conn.executescript((HERE / "0002_notes.sql").read_text())
print("migration applied: 0001_init.sql + 0002_notes.sql")

# ---------------------------------------------------------------------------
# Sample data
# ---------------------------------------------------------------------------
conn.executescript(
    """
INSERT INTO user (id, username, email, password_hash, created_at) VALUES
  ('u-a', 'alice', 'alice@example.test', 'h', 1),
  ('u-b', 'bob',   'bob@example.test',   'h', 1),
  ('u-c', 'carol', 'carol@example.test', 'h', 1),
  ('u-d', 'dave',  'dave@example.test',  'h', 1);

INSERT INTO profiles (user_id, display_name, avatar_key, updated_at) VALUES
  ('u-a', 'Alice', 'avatars/alice.png', 1),
  ('u-b', 'Bob',   'avatars/bob.png',   1),
  ('u-c', 'Carol', NULL,                1),
  ('u-d', 'Dave',  NULL,                1);

INSERT INTO friendships (user_id, friend_id, status, created_at) VALUES
  ('u-a', 'u-b', 'accepted', 1),
  ('u-b', 'u-a', 'accepted', 1),
  ('u-a', 'u-c', 'accepted', 1),
  ('u-c', 'u-a', 'accepted', 1),
  ('u-b', 'u-c', 'accepted', 1),
  ('u-c', 'u-b', 'accepted', 1);

INSERT INTO conversations (id, kind, title, created_by, created_at)
VALUES ('c-1', 'group', 'Trip', 'u-a', 1);

INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES
  ('c-1', 'u-a', 1), ('c-1', 'u-b', 1), ('c-1', 'u-c', 1);

INSERT INTO attachments (id, owner_id, r2_key, mime_type, size_bytes, created_at) VALUES
  ('att-1', 'u-a', 'r2/note-old.png',   'image/png', 100, 1),
  ('att-2', 'u-b', 'r2/note-budget.png','image/png', 100, 1),
  ('att-3', 'u-b', 'r2/bob-extra.png',  'image/png', 100, 1);

INSERT INTO notes
  (id, owner_id, title, body, created_at, updated_at, content_type, preview,
   color, version, search_text, last_edited_by)
VALUES
  ('n-1', 'u-a', 'Groceries', 'milk and eggs', 1000, 2000, 'text',
   'Groceries milk and eggs', 'yellow', 1, 'Groceries milk and eggs', 'u-a'),
  ('n-2', 'u-a', 'Shopping list',
   '{"items":[{"id":"i1","text":"milk","checked":false},{"id":"i2","text":"call mom","checked":true}]}',
   1200, 3000, 'checklist', 'milk, call mom', 'green', 1,
   'Shopping list milk call mom', 'u-a'),
  ('n-3', 'u-b', 'Budget', 'quarterly budget', 1300, 4000, 'text',
   'Budget quarterly budget', 'blue', 1, 'Budget quarterly budget', 'u-b'),
  ('n-4', 'u-b', 'Secret', 'not for alice', 1400, 2500, 'text',
   'Secret not for alice', 'pink', 1, 'Secret not for alice', 'u-b'),
  ('n-5', 'u-a', 'Old', 'expired note', 1000, 5100, 'text',
   'Old expired note', 'default', 1, 'Old expired note', 'u-a'),
  ('n-6', 'u-b', 'Private', 'bob only', 1500, 3500, 'text',
   'Private bob only', 'default', 1, 'Private bob only', 'u-b');

UPDATE notes SET trashed_at = 5000, purge_after = 6000 WHERE id = 'n-5';

INSERT INTO note_attachments (note_id, attachment_id, sort_order, created_at)
VALUES ('n-5', 'att-1', 0, 1), ('n-3', 'att-2', 0, 1);

INSERT INTO note_pins (user_id, note_id, pinned_at) VALUES ('u-a', 'n-1', 2000);

INSERT INTO note_shares
  (note_id, user_id, permission, source, source_chat_id, shared_by,
   created_at, updated_at, revoked_at)
VALUES
  ('n-2', 'u-b', 'view', 'direct', NULL, 'u-a', 3000, 3000, NULL),
  ('n-3', 'u-a', 'edit', 'direct', NULL, 'u-b', 4000, 4000, NULL),
  ('n-4', 'u-a', 'view', 'direct', NULL, 'u-b', 2500, 2600, 2600),
  ('n-5', 'u-c', 'view', 'direct', NULL, 'u-a', 5100, 5100, NULL);

INSERT INTO note_tombstones (note_id, user_id, deleted_at)
VALUES ('n-7-purged', 'u-a', 2200);
"""
)

# ---------------------------------------------------------------------------
section("1. Notes grid, keyset page 1 (limit 2) — user A")
page1 = q(
    """
WITH visible AS (
  SELECT n.id, n.preview, n.color, n.content_type, n.updated_at, n.version,
    CASE WHEN p.note_id IS NOT NULL THEN 1 ELSE 0 END AS is_pinned,
    CASE WHEN s.note_id IS NOT NULL AND s.seen_at IS NULL THEN 1 ELSE 0 END AS is_new,
    COALESCE(pr.display_name, u.username) AS author_name, pr.avatar_key
  FROM notes n
  JOIN user u ON u.id = n.owner_id
  LEFT JOIN profiles pr ON pr.user_id = n.owner_id
  LEFT JOIN note_shares s
    ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
  LEFT JOIN note_pins p ON p.note_id = n.id AND p.user_id = ?
  WHERE (n.owner_id = ? OR s.note_id IS NOT NULL)
    AND n.trashed_at IS NULL
    AND (n.owner_id = ? OR s.hidden_at IS NULL)
)
SELECT id, preview, color, content_type, updated_at, version, is_pinned, is_new,
       author_name, avatar_key
FROM visible
WHERE ? IS NULL OR is_pinned < ? OR (is_pinned = ? AND updated_at < ?)
   OR (is_pinned = ? AND updated_at = ? AND id < ?)
ORDER BY is_pinned DESC, updated_at DESC, id DESC
LIMIT ?;
""",
    (A, A, A, A, None, None, None, None, None, None, None, 2),
)
show("page 1", page1)

last = page1[-1]
page2 = q(
    """
WITH visible AS (
  SELECT n.id, n.preview, n.color, n.content_type, n.updated_at, n.version,
    CASE WHEN p.note_id IS NOT NULL THEN 1 ELSE 0 END AS is_pinned,
    CASE WHEN s.note_id IS NOT NULL AND s.seen_at IS NULL THEN 1 ELSE 0 END AS is_new,
    COALESCE(pr.display_name, u.username) AS author_name, pr.avatar_key
  FROM notes n
  JOIN user u ON u.id = n.owner_id
  LEFT JOIN profiles pr ON pr.user_id = n.owner_id
  LEFT JOIN note_shares s
    ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
  LEFT JOIN note_pins p ON p.note_id = n.id AND p.user_id = ?
  WHERE (n.owner_id = ? OR s.note_id IS NOT NULL)
    AND n.trashed_at IS NULL
    AND (n.owner_id = ? OR s.hidden_at IS NULL)
)
SELECT id, preview, color, content_type, updated_at, version, is_pinned, is_new,
       author_name, avatar_key
FROM visible
WHERE ? IS NULL OR is_pinned < ? OR (is_pinned = ? AND updated_at < ?)
   OR (is_pinned = ? AND updated_at = ? AND id < ?)
ORDER BY is_pinned DESC, updated_at DESC, id DESC
LIMIT ?;
""",
    (A, A, A, A, last["is_pinned"], last["is_pinned"], last["is_pinned"],
     last["updated_at"], last["is_pinned"], last["updated_at"], last["id"], 2),
)
show(f"page 2 (cursor = {last['id']})", page2)

# ---------------------------------------------------------------------------
section("2. Open note n-2 as B, then mark seen")
q(
    "UPDATE note_shares SET seen_at = COALESCE(seen_at, ?) "
    "WHERE note_id = ? AND user_id = ? AND revoked_at IS NULL",
    (NOW, "n-2", B),
)
show(
    "open n-2 (B, view share)",
    q(
        """
SELECT n.id, n.title, n.content_type, n.version, n.trashed_at,
       COALESCE(pr.display_name, u.username) AS author_name, pr.avatar_key,
       CASE WHEN n.owner_id = ? THEN 'owner' ELSE s.permission END AS access,
       s.seen_at, s.hidden_at
FROM notes n
JOIN user u ON u.id = n.owner_id
LEFT JOIN profiles pr ON pr.user_id = n.owner_id
LEFT JOIN note_shares s
  ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
WHERE n.id = ? AND (n.owner_id = ? OR s.note_id IS NOT NULL)
""",
        (B, B, "n-2", B),
    ),
)
show(
    "open n-6 as A (should leak nothing)",
    q(
        """
SELECT n.id FROM notes n
LEFT JOIN note_shares s
  ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
WHERE n.id = ? AND (n.owner_id = ? OR s.note_id IS NOT NULL)
""",
        (A, "n-6", A),
    ),
)

# ---------------------------------------------------------------------------
section("3. Optimistic-concurrency save")
save = q(
    """
UPDATE notes
SET title = ?, body = ?, content_type = ?, preview = ?, color = ?,
    search_text = ?, version = version + 1, updated_at = ?, last_edited_by = ?
WHERE id = ? AND version = ? AND trashed_at IS NULL
  AND (owner_id = ? OR EXISTS (
    SELECT 1 FROM note_shares s
    WHERE s.note_id = notes.id AND s.user_id = ?
      AND s.permission = 'edit' AND s.revoked_at IS NULL))
RETURNING version, updated_at
""",
    ("Shopping list v2", '{"items":[{"id":"i1","text":"milk","checked":true}]}',
     "checklist", "milk", "green", "Shopping list v2 milk", 7000, A,
     "n-2", 1, A, A),
)
show("owner save n-2, expected version 1", save)

stale = q(
    """
UPDATE notes SET version = version + 1, updated_at = ?
WHERE id = ? AND version = ? AND trashed_at IS NULL AND owner_id = ?
RETURNING version
""",
    (7001, "n-2", 1, A),
)
show("retry n-2 with stale version 1", stale)
show("conflict detail", q(
    "SELECT version, trashed_at FROM notes WHERE id = ?", ("n-2",)
))

editor_save = q(
    """
UPDATE notes SET title = ?, body = ?, content_type = ?, preview = ?, color = ?,
    search_text = ?, version = version + 1, updated_at = ?, last_edited_by = ?
WHERE id = ? AND version = ? AND trashed_at IS NULL
  AND (owner_id = ? OR EXISTS (
    SELECT 1 FROM note_shares s
    WHERE s.note_id = notes.id AND s.user_id = ?
      AND s.permission = 'edit' AND s.revoked_at IS NULL))
RETURNING version, updated_at
""",
    ("Budget v2", "quarterly budget updated", "text", "Budget updated",
     "blue", "Budget v2 quarterly budget updated", 7100, A, "n-3", 1, A, A),
)
show("A saves shared n-3 with edit permission", editor_save)

viewer_save = q(
    """
UPDATE notes SET version = version + 1, updated_at = ?
WHERE id = ? AND version = ? AND trashed_at IS NULL
  AND (owner_id = ? OR EXISTS (
    SELECT 1 FROM note_shares s
    WHERE s.note_id = notes.id AND s.user_id = ?
      AND s.permission = 'edit' AND s.revoked_at IS NULL))
RETURNING version
""",
    (7002, "n-2", 2, B, B),
)
show("B tries to save view-only n-2", viewer_save)

# ---------------------------------------------------------------------------
section("4. Share n-1 into chat c-1 (A owns it), then retry")
SHARE_SQL = """
INSERT INTO note_shares (
  note_id, user_id, permission, source, source_chat_id,
  shared_by, created_at, updated_at
)
SELECT ?, cm.user_id, ?, 'chat', ?, ?, ?, ?
FROM conversation_members cm
WHERE cm.conversation_id = ? AND cm.user_id <> ?
  AND EXISTS (SELECT 1 FROM notes n
              WHERE n.id = ? AND n.owner_id = ? AND n.trashed_at IS NULL)
  AND EXISTS (SELECT 1 FROM conversation_members sender
              WHERE sender.conversation_id = ? AND sender.user_id = ?)
ON CONFLICT(note_id, user_id) DO UPDATE SET
  permission = CASE
    WHEN note_shares.permission = 'edit' OR excluded.permission = 'edit'
      THEN 'edit' ELSE 'view' END,
  source = 'chat', source_chat_id = excluded.source_chat_id,
  shared_by = excluded.shared_by, updated_at = excluded.updated_at,
  hidden_at = NULL,
  seen_at = CASE WHEN note_shares.revoked_at IS NOT NULL
                 THEN NULL ELSE note_shares.seen_at END,
  revoked_at = NULL
"""
MESSAGE_SQL = """
INSERT INTO messages (id, conversation_id, sender_id, type, body, note_id, created_at)
SELECT ?, ?, ?, 'note', ?, ?, ?
WHERE EXISTS (SELECT 1 FROM notes n
              WHERE n.id = ? AND n.owner_id = ? AND n.trashed_at IS NULL)
  AND EXISTS (SELECT 1 FROM conversation_members cm
              WHERE cm.conversation_id = ? AND cm.user_id = ?)
ON CONFLICT(id) DO NOTHING
"""
share_params = ("n-1", "view", "c-1", A, NOW, NOW, "c-1", A, "n-1", A, "c-1", A)
msg_params = ("msg-1", "c-1", A, "Groceries", "n-1", NOW, "n-1", A, "c-1", A)
conn.execute("BEGIN")
conn.execute(SHARE_SQL, share_params)
conn.execute(MESSAGE_SQL, msg_params)
conn.execute("COMMIT")
show("shares for n-1 after first share", q(
    "SELECT note_id, user_id, permission, source, source_chat_id "
    "FROM note_shares WHERE note_id='n-1' ORDER BY user_id"
))
conn.execute("BEGIN")
conn.execute(SHARE_SQL, share_params)
conn.execute(MESSAGE_SQL, msg_params)
conn.execute("COMMIT")
show("after retry (idempotent)", q(
    "SELECT (SELECT COUNT(*) FROM note_shares WHERE note_id='n-1') AS shares, "
    "(SELECT COUNT(*) FROM messages WHERE note_id='n-1') AS messages"
))

# ---------------------------------------------------------------------------
section("5. FTS search, access filtered")
show("A: 'budget' (n-3 shared edit, n-1/n-2 owned)", q(
    """
SELECT n.id, n.title, bm25(notes_fts) AS rank
FROM notes_fts
JOIN notes n ON n.id = notes_fts.note_id
LEFT JOIN note_shares s ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
WHERE notes_fts MATCH ? AND n.trashed_at IS NULL
  AND (n.owner_id = ? OR s.note_id IS NOT NULL)
  AND (n.owner_id = ? OR s.hidden_at IS NULL)
ORDER BY rank, n.updated_at DESC LIMIT ?
""", (A, "budget", A, A, 20)))
show("A: 'secret' (n-4 is revoked => leak test)", q(
    """
SELECT n.id, n.title FROM notes_fts
JOIN notes n ON n.id = notes_fts.note_id
LEFT JOIN note_shares s ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
WHERE notes_fts MATCH ? AND n.trashed_at IS NULL
  AND (n.owner_id = ? OR s.note_id IS NOT NULL)
  AND (n.owner_id = ? OR s.hidden_at IS NULL)
ORDER BY bm25(notes_fts), n.updated_at DESC LIMIT ?
""", (A, "secret", A, A, 20)))
show("B: 'milk' (n-2 direct + n-1 chat share)", q(
    """
SELECT n.id, n.title FROM notes_fts
JOIN notes n ON n.id = notes_fts.note_id
LEFT JOIN note_shares s ON s.note_id = n.id AND s.user_id = ? AND s.revoked_at IS NULL
WHERE notes_fts MATCH ? AND n.trashed_at IS NULL
  AND (n.owner_id = ? OR s.note_id IS NOT NULL)
  AND (n.owner_id = ? OR s.hidden_at IS NULL)
ORDER BY bm25(notes_fts), n.updated_at DESC LIMIT ?
""", (B, "milk", B, B, 20)))

# ---------------------------------------------------------------------------
section("6. Sync since t=1500 — A")
show("changed since 1500", q(
    """
SELECT n.id AS note_id, n.version, n.updated_at, n.trashed_at, 'owner' AS state
FROM notes n WHERE n.owner_id = ? AND n.updated_at > ?
UNION ALL
SELECT n.id, n.version, n.updated_at, n.trashed_at,
       CASE WHEN s.revoked_at IS NOT NULL THEN 'revoked' ELSE 'shared' END
FROM note_shares s JOIN notes n ON n.id = s.note_id
WHERE s.user_id = ? AND (s.updated_at > ? OR n.updated_at > ?)
UNION ALL
SELECT t.note_id, 0, t.deleted_at, NULL, 'deleted'
FROM note_tombstones t WHERE t.user_id = ? AND t.deleted_at > ?
ORDER BY updated_at DESC
""", (A, 1500, A, 1500, 1500, A, 1500)))

# ---------------------------------------------------------------------------
section("7. Unseen badge counts")
for who, label in ((A, "A"), (B, "B"), (C, "C")):
    show(f"unseen for {label}", q(
        """
SELECT COUNT(*) AS unseen_count
FROM note_shares s JOIN notes n ON n.id = s.note_id
WHERE s.user_id = ? AND s.seen_at IS NULL AND s.hidden_at IS NULL
  AND s.revoked_at IS NULL AND n.trashed_at IS NULL
""", (who,)))

# ---------------------------------------------------------------------------
section("8. Trash purge: n-5 is past purge_after")
expired = q(
    """
WITH expired AS (
  SELECT id, owner_id FROM notes
  WHERE purge_after IS NOT NULL AND purge_after <= ?
  ORDER BY purge_after LIMIT ?)
SELECT e.id AS note_id, e.owner_id, na.attachment_id, a.r2_key
FROM expired e
LEFT JOIN note_attachments na ON na.note_id = e.id
LEFT JOIN attachments a ON a.id = na.attachment_id
""", (NOW, 50))
show("8a expired notes + R2 keys", expired)
expired_ids = sorted({r["note_id"] for r in expired})
att_ids = sorted({r["attachment_id"] for r in expired if r["attachment_id"]})
marks = ",".join("?" for _ in expired_ids)
conn.execute("BEGIN")
conn.execute(
    f"INSERT INTO note_tombstones(note_id,user_id,deleted_at) "
    f"SELECT id, owner_id, ? FROM notes WHERE id IN ({marks}) "
    f"ON CONFLICT(note_id,user_id) DO UPDATE SET deleted_at=excluded.deleted_at",
    (NOW, *expired_ids),
)
conn.execute(
    f"INSERT INTO note_tombstones(note_id,user_id,deleted_at) "
    f"SELECT note_id,user_id,? FROM note_shares WHERE note_id IN ({marks}) "
    f"ON CONFLICT(note_id,user_id) DO UPDATE SET deleted_at=excluded.deleted_at",
    (NOW, *expired_ids),
)
conn.execute(f"DELETE FROM notes WHERE id IN ({marks})", expired_ids)
if att_ids:
    amarks = ",".join("?" for _ in att_ids)
    conn.execute(
        f"INSERT INTO r2_deletions(r2_key,queued_at) "
        f"SELECT a.r2_key,? FROM attachments a WHERE a.id IN ({amarks}) "
        f"AND NOT EXISTS (SELECT 1 FROM note_attachments na WHERE na.attachment_id=a.id) "
        f"ON CONFLICT(r2_key) DO NOTHING",
        (NOW, *att_ids),
    )
    conn.execute(
        f"DELETE FROM attachments WHERE id IN ({amarks}) "
        f"AND NOT EXISTS (SELECT 1 FROM note_attachments na WHERE na.attachment_id=attachments.id)",
        att_ids,
    )
conn.execute("COMMIT")
show("tombstones for n-5", q(
    "SELECT note_id,user_id,deleted_at FROM note_tombstones WHERE note_id='n-5'"
))
show("R2 cleanup queue", q("SELECT r2_key,queued_at FROM r2_deletions ORDER BY r2_key"))
show("n-5 still present?", q("SELECT id FROM notes WHERE id='n-5'"))
show("n-5 FTS still present?", q("SELECT note_id FROM notes_fts WHERE note_id='n-5'"))

# ---------------------------------------------------------------------------
section("Constraint checks (negative tests)")
error(
    "direct share to non-friend D",
    "INSERT INTO note_shares(note_id,user_id,permission,source,shared_by,created_at,updated_at) "
    "VALUES('n-1','u-d','view','direct','u-a',1,1)",
)
error(
    "non-owner shared_by",
    "INSERT INTO note_shares(note_id,user_id,permission,source,shared_by,created_at,updated_at) "
    "VALUES('n-1','u-c','view','direct','u-b',1,1)",
)
error(
    "checklist body is not JSON",
    "INSERT INTO notes(id,owner_id,title,body,created_at,updated_at,content_type) "
    "VALUES('n-bad','u-a','bad','not json',1,1,'checklist')",
)
error(
    "trashed without purge_after",
    "INSERT INTO notes(id,owner_id,title,body,created_at,updated_at,trashed_at) "
    "VALUES('n-bad2','u-a','bad','x',1,1,5)",
)
conn.execute(
    "INSERT INTO notes(id,owner_id,title,body,created_at,updated_at,content_type) "
    "VALUES('n-cap','u-a','cap','x',500,500,'text')"
)
for i in range(10):
    conn.execute(
        "INSERT INTO attachments(id,owner_id,r2_key,mime_type,size_bytes,created_at) "
        "VALUES(?,?,?,'image/png',1,1)", (f"cap-att-{i}", A, f"r2/cap-{i}.png")
    )
    conn.execute(
        "INSERT INTO note_attachments(note_id,attachment_id,sort_order,created_at) "
        "VALUES('n-cap',?,?,1)", (f"cap-att-{i}", i)
    )
conn.execute(
    "INSERT INTO attachments(id,owner_id,r2_key,mime_type,size_bytes,created_at) "
    "VALUES('cap-att-10','u-a','r2/cap-10.png','image/png',1,1)"
)
try:
    print("\n11th note_attachment on one note")
    conn.execute(
        "INSERT INTO note_attachments(note_id,attachment_id,sort_order,created_at) "
        "VALUES('n-cap','cap-att-10',10,1)"
    )
except sqlite3.DatabaseError as exc:
    print(f"\n  11th note_attachment\n  rejected: {exc}")
else:
    print("\n  11th note_attachment\n  UNEXPECTEDLY ACCEPTED")

# ---------------------------------------------------------------------------
section("9. Account deletion for B")
conn.execute("BEGIN")
conn.execute(
    "INSERT INTO note_tombstones(note_id,user_id,deleted_at) "
    "SELECT s.note_id,s.user_id,? FROM note_shares s JOIN notes n ON n.id=s.note_id "
    "WHERE n.owner_id=? AND s.user_id<>? "
    "ON CONFLICT(note_id,user_id) DO UPDATE SET deleted_at=excluded.deleted_at",
    (NOW, B, B),
)
conn.execute(
    "INSERT INTO r2_deletions(r2_key,queued_at) "
    "SELECT a.r2_key,? FROM attachments a WHERE a.owner_id=? "
    "ON CONFLICT(r2_key) DO NOTHING", (NOW, B))
conn.execute(
    "INSERT INTO r2_deletions(r2_key,queued_at) "
    "SELECT p.avatar_key,? FROM profiles p WHERE p.user_id=? AND p.avatar_key IS NOT NULL "
    "ON CONFLICT(r2_key) DO NOTHING", (NOW, B))
conn.execute("DELETE FROM user WHERE id=?", (B,))
conn.execute("COMMIT")
show("tombstones created for B's notes", q(
    "SELECT note_id,user_id FROM note_tombstones WHERE note_id IN ('n-3','n-4','n-6') "
    "ORDER BY note_id,user_id"))
show("B's rows after cascade", q(
    "SELECT (SELECT COUNT(*) FROM user WHERE id='u-b') AS users, "
    "(SELECT COUNT(*) FROM notes WHERE owner_id='u-b') AS notes, "
    "(SELECT COUNT(*) FROM note_attachments WHERE note_id='n-3') AS links, "
    "(SELECT COUNT(*) FROM note_shares WHERE user_id='u-b') AS shares_received"))
show("R2 cleanup queue", q("SELECT r2_key FROM r2_deletions ORDER BY r2_key"))
show("A's sync sees tombstones since 9000", q(
    "SELECT note_id,deleted_at FROM note_tombstones WHERE user_id='u-a' AND deleted_at>9000 "
    "ORDER BY note_id"))
show("A can still reach n-2, n-1 (not B-owned)", q(
    "SELECT id FROM notes WHERE id IN ('n-1','n-2') AND owner_id='u-a' ORDER BY id"))

print("\nall checks complete")
