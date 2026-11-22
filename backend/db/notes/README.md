# Notes schema

Files:

- `0001_init.sql` — **test fixture only**. The original `0001_init.sql` was not
  available in this session. It reproduces the interface `0002_notes.sql`
  depends on (`user`, `profiles`, `friendships`, `attachments`, `conversations`,
  `conversation_members`, `messages`, `notes`). Replace it with the real file.
- `0002_notes.sql` — the migration.
- `queries.sql` — the nine prepared statements.
- `test_notes.py` — runs both migrations and every query against in-memory
  SQLite 3.46.

Run:

```sh
python3 test_notes.py
```

## Migration strategy

No table rebuild is needed. All changes to `notes` are `ALTER TABLE ADD COLUMN`,
which D1 supports. SQLite cannot add table-level `CHECK` constraints with
`ALTER`, so the cross-column rules are triggers:

- checklist body must be JSON with an `items` array
- `trashed_at` and `purge_after` must be set together, with `purge_after` later
- note payload is capped at 1 MiB to leave headroom under D1's 2 MiB row limit

If your real `0001_init.sql` does not have `conversation_members`, add it before
applying `0002`; the chat-share query needs it. Likewise, `0002` assumes
`profiles.display_name` and `profiles.avatar_key`; adjust the join if your
profiles table names those columns differently.

## Checklist: JSON in `notes.body`, not a child table

Stored as:

```json
{"items":[{"id":"...","text":"milk","checked":false}]}
```

Chosen over `note_checklist_items` because:

- **2 MB row limit**: a checklist is tiny compared with 1 MiB. Splitting it into
  rows adds overhead without buying meaningful capacity, and a note is still
  capped by its own row.
- **Optimistic concurrency**: saves are note-level (`version` check). A separate
  item table would still need a note-level version to avoid lost updates, so it
  would add joins without improving conflict handling.
- **Offline sync**: one note row round-trips atomically. A child table needs
  extra fetch/patch calls, change tracking per item, and N+1 reads for the grid.
- **100 bound params**: loading/updating a checklist does not need one parameter
  per item.

Trade-offs:

- Toggling one checkbox rewrites the whole JSON body and bumps the note version.
  That is acceptable for note-sized content but not for thousands of items.
- Partial item updates are impossible; two editors on the same note conflict at
  note granularity. If per-item collaboration becomes a requirement, move to
  `note_checklist_items(note_id, item_id, text, checked, sort_order, updated_at)`
  and add item-level versioning.
- The app must keep `notes.search_text` in sync with item text. A child table
  could have triggers aggregate item text automatically; JSON cannot without a
  harder-to-audit trigger.

## Access model and leak prevention

There is no per-viewer FTS index. `notes_fts` indexes all live note text once,
server-side, and every search query joins the same access predicate used by the
grid:

```sql
n.owner_id = :me
OR (s.user_id = :me AND s.revoked_at IS NULL)
```

Consequences:

- Search never returns a note the viewer cannot open, even though the FTS table
  itself contains everyone's text. The FTS table is never exposed to clients.
- Hidden shares (`hidden_at`) are excluded from grid/search/badge but still
  readable by direct link until revoked. Revocation (`revoked_at`) removes
  access.
- Sync includes revoked shares and purged tombstones, so a client can delete
  local copies. It never includes notes the user never had access to.
- The badge count reads only the viewer's non-revoked, non-hidden, unseen
  shares; it cannot count another user's notes.
- Do not build ad-hoc reads against `notes` without the access join. That is the
  one rule that keeps all nine queries safe.

## What the database enforces vs. what the app must enforce

Database-enforced (triggers/constraints):

- username/user uniqueness and foreign-key cascades
- one share per (note, user), one pin per (user, note), one attachment link
- only the note owner can be `shared_by` on a share
- direct shares require an accepted friendship; chat shares intentionally do not
- recipient is not the owner/self
- max 10 attachments per note
- checklist shape, trash timestamp pairing, row-size headroom
- edit saves only for owner or `edit` permission, only when `version` matches

Application-enforced (D1 cannot do it):

- **Caller identity.** D1 has no row-level security. SQL sees only bound values.
  The Worker must verify the JWT/session and bind `:me` from the token, never
  from the request body.
- **Only the owner can delete, change access, or remove people.** A trigger can
  see `shared_by`, but it cannot see who is calling. Check
  `notes.owner_id = :me` before trash/restore/share/revoke.
- **Only the owner can reshare.** The owner trigger is a backstop; the Worker
  must still reject non-owner requests, because an attacker who controls the
  bound `shared_by` value could satisfy it.
- **Friends-only.** The trigger checks the friendship row, but the Worker should
  return a clean 403 and avoid revealing whether a user exists.
- **Chat membership and message send permission** before sharing into a chat.
- **Exactly-one-transaction semantics** for multi-statement operations:
  `db.batch()` for share+message, purge batches, and account deletion.

## Trash, purge, and R2

Deleting sets `trashed_at` and `purge_after = trashed_at + 30 days`. Recipients
keep access and see `trashed_at` ("Deleted by the author"). "Remove from my
list" sets only `note_shares.hidden_at`.

Purging is a multi-step job because D1 and R2 cannot share a transaction:

1. `8a` selects expired notes and their R2 keys.
2. `8b` writes `note_tombstones` for the owner and every recipient.
3. `8c` deletes note rows (cascades links/shares/pins; FTS trigger removes text).
4. `8d` queues R2 keys in `r2_deletions` and deletes only attachments with no
   remaining note reference.
5. The R2 worker deletes the object, then removes the outbox row. On failure it
   increments `attempts` and stores `last_error`; the DB stays consistent.

Account deletion follows the same pattern: tombstones for recipients, queue the
R2 keys the account owns (attachments and avatar), delete the `user` row, then
drain the outbox. Collaborator-owned images attached to the departing user's
notes are left with the collaborator; only owned objects are deleted. A failed
R2 delete leaves a retryable row rather than a partially deleted account.
Deleting the user cascades notes, shares, pins, memberships, friendships and
owned attachments; `messages.note_id` becomes `NULL` so the chat message
remains.

## Trade-offs and limits

- **One share row per recipient.** This keeps seen/hidden/pin state simple, but
  the row records only the latest grant source. If a user is granted access
  directly and through a chat, re-sharing overwrites `source`/`source_chat_id`,
  and revoking the row removes both. Permissions merge upward (edit wins). If
  independent grants are required, add `note_share_grants` and derive effective
  access from non-revoked grants.
- **Keyset pagination, not OFFSET.** The cursor is
  `(is_pinned, updated_at, id)`. Pinning or editing while scrolling can shift
  rows; refresh rather than trying to make a live sort stable.
- **Computed badge.** No counter table, so no drift. The partial index
  `idx_note_shares_unseen` keeps it cheap.
- **Tombstones outlive notes.** `note_tombstones.note_id` deliberately has no
  foreign key. Purge them with a retention job (for example after 90 days) once
  all clients have synced.
- **D1 limits.** `notes` has about 15 columns (well under 100). Note payload is
  capped at 1 MiB, under the 2 MiB row limit. Queries use `?` placeholders;
  batch note-id lists in chunks of 50, under the 100-parameter limit. Search uses
  FTS5, not `LIKE`, so the 50-byte LIKE-pattern limit does not apply.
- **Not end-to-end encrypted.** Note text is readable by the Worker and D1 for
  access checks, previews, and full-text search. D1/R2 encrypt at rest, but this
  is not E2E encryption. Do not claim otherwise in the UI.
