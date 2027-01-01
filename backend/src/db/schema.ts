import { sql } from "drizzle-orm";
import {
  check,
  index,
  int,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex
} from "drizzle-orm/sqlite-core";

export const usersTable = sqliteTable("users", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  first_name: text().notNull(),
  last_name: text().notNull(),
  age: int().notNull(),
  email: text().notNull().unique(),
  password_hash: text().notNull(),
  role: text().notNull().$default(() => "user"),
  privacy: text().notNull().default("public"),
  // Null until the user confirms the OTP sent to their email address.
  email_verified_at: int()
}, (table) => [
  check("users_role_check", sql`${table.role} IN ('user', 'admin')`),
  check("users_privacy_check", sql`${table.privacy} IN ('public', 'private')`)
]);

// One active OTP per email + purpose. Issuing a new code replaces the row so
// old codes stop working immediately, and a successful verification deletes
// it. Only a keyed hash of the six-digit code is stored.
export const emailOtpsTable = sqliteTable("email_otps", {
  email: text().notNull(),
  purpose: text().notNull(),
  code_hash: text().notNull(),
  expires_at: int().notNull(),
  attempts: int().notNull().default(0),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.email, table.purpose] }),
  index("idx_email_otps_expires").on(table.expires_at),
  check(
    "email_otps_purpose_check",
    sql`${table.purpose} IN ('signup', 'password_reset')`
  ),
  check("email_otps_attempts_check", sql`${table.attempts} >= 0`)
]);

export const usernamesTable = sqliteTable("usernames", {
  username: text().primaryKey().notNull(),
  user_id: text().notNull().unique().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull(),
  updated_at: int().notNull(),
  update_count: int().notNull().default(0)
}, (table) => [
  check("usernames_update_count_check", sql`${table.update_count} >= 0`),
  // The API lowercases before writing; this keeps direct SQL honest so the
  // case-sensitive primary key still means case-insensitive uniqueness.
  check(
    "usernames_format_check",
    sql`${table.username} = lower(${table.username})
      AND length(${table.username}) BETWEEN 3 AND 30`
  )
]);

export const profilesTable = sqliteTable("profiles", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  user_id: text().notNull().references(() => usersTable.id),
  bio: text(),
  avatar_key: text(),
  status: text().notNull().default("free"),
  status_until: int(),
  find_me: text().notNull().default("everyone"),
  friend_requests: text().notNull().default("everyone"),
  chat_theme_id: text(),
  created_at: int().notNull()
}, (table) => [
  check("profiles_status_check", sql`${table.status} IN ('free', 'busy', 'sleeping')`),
  check("profiles_find_me_check", sql`${table.find_me} IN ('everyone', 'friends_of_friends', 'nobody')`),
  check("profiles_friend_requests_check", sql`${table.friend_requests} IN ('everyone', 'friends_of_friends', 'nobody')`)
]);

export const friendshipsTable = sqliteTable("friendships", {
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  friend_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.user_id, table.friend_id] }),
  check("friendships_no_self_friend", sql`${table.user_id} <> ${table.friend_id}`),
  index("idx_friendships_friend").on(table.friend_id)
]);

// Pending/accepted friend requests. `pair_key` is the two user ids sorted so a
// single pending request can exist per pair regardless of who asked first.
export const friendRequestsTable = sqliteTable("friend_requests", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  sender_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  recipient_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  pair_key: text().notNull(),
  status: text().notNull().default("pending"),
  created_at: int().notNull(),
  responded_at: int(),
  notification_id: text()
}, (table) => [
  check("friend_requests_no_self", sql`${table.sender_id} <> ${table.recipient_id}`),
  check(
    "friend_requests_status_check",
    sql`${table.status} IN ('pending', 'accepted', 'declined', 'cancelled')`
  ),
  uniqueIndex("idx_friend_requests_pending_pair")
    .on(table.pair_key)
    .where(sql`${table.status} = 'pending'`),
  index("idx_friend_requests_recipient").on(
    table.recipient_id,
    table.status,
    table.created_at
  ),
  index("idx_friend_requests_sender").on(
    table.sender_id,
    table.status,
    table.created_at
  )
]);

export const chatConversationsTable = sqliteTable("chat_conversations", {
  id: text().primaryKey(),
  direct_key: text().notNull().unique(),
  created_by: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull(),
  // Denormalised copy of the newest message so the chat list can be rendered
  // with one D1 query instead of calling the per-conversation Durable Object.
  last_message_id: text(),
  last_message_text: text(),
  last_message_sender_id: text(),
  last_message_at: int(),
  // Set once the summary above has been backfilled from the Durable Object.
  summary_synced_at: int()
}, (table) => [
  index("idx_chat_conversations_last_message").on(table.last_message_at)
]);

export const chatParticipantsTable = sqliteTable("chat_participants", {
  conversation_id: text().notNull().references(() => chatConversationsTable.id, { onDelete: "cascade" }),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  joined_at: int().notNull(),
  // Per-user read cursor: unread_count is incremented when the peer sends a
  // message and reset when this user opens the conversation.
  last_read_at: int(),
  unread_count: int().notNull().default(0),
  muted: int().notNull().default(0)
}, (table) => [
  primaryKey({ columns: [table.conversation_id, table.user_id] }),
  index("idx_chat_participants_user").on(table.user_id, table.conversation_id)
]);

// Messages live in each conversation's Durable Object. "Delete for me" is a
// viewer-scoped tombstone, so it is stored here rather than in the shared room.
export const chatMessageHidesTable = sqliteTable("chat_message_hides", {
  conversation_id: text().notNull().references(() => chatConversationsTable.id, { onDelete: "cascade" }),
  message_id: text().notNull(),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  hidden_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.message_id, table.user_id] }),
  index("idx_chat_message_hides_user").on(table.user_id, table.conversation_id)
]);

// Chat images live in R2. The row tracks ownership, the conversation that may
// read the object, and when the recipient saw it so the object can be dropped
// from R2 as soon as it has been delivered.
export const chatImagesTable = sqliteTable("chat_images", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  conversation_id: text().notNull().references(() => chatConversationsTable.id, { onDelete: "cascade" }),
  uploader_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  message_id: text(),
  client_message_id: text(),
  r2_key: text().notNull().unique(),
  mime_type: text().notNull(),
  size_bytes: int().notNull(),
  width: int(),
  height: int(),
  // Decoded before the image loads so the bubble can show a placeholder.
  blur_hash: text(),
  created_at: int().notNull(),
  seen_at: int(),
  deleted_at: int()
}, (table) => [
  index("idx_chat_images_conversation").on(table.conversation_id, table.created_at),
  index("idx_chat_images_message").on(table.message_id),
  index("idx_chat_images_active_cleanup")
    .on(table.created_at, table.id)
    .where(sql`${table.deleted_at} IS NULL`),
  index("idx_chat_images_deleted")
    .on(table.deleted_at, table.id)
    .where(sql`${table.deleted_at} IS NOT NULL`)
]);

export const blocksTable = sqliteTable("blocks", {
  blocker_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  blocked_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.blocker_id, table.blocked_id] }),
  check("blocks_no_self_block", sql`${table.blocker_id} <> ${table.blocked_id}`)
]);

export const attachmentsTable = sqliteTable("attachments", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  r2_key: text().notNull().unique(),
  mime_type: text().notNull(),
  size_bytes: int().notNull(),
  width: int(),
  height: int(),
  duration_ms: int(),
  created_at: int().notNull()
}, (table) => [
  index("idx_attachments_owner").on(table.owner_id)
]);

export const pingsTable = sqliteTable("pings", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  type: text().notNull(),
  body: text(),
  bg: text(),
  attachment_id: text(),
  thumb_key: text(),
  audience_type: text().notNull(),
  circle_id: text(),
  created_at: int().notNull(),
  expires_at: int().notNull(),
  deleted_at: int()
}, (table) => [
  index("idx_pings_owner_expires").on(table.owner_id, table.expires_at),
  index("idx_pings_expires").on(table.expires_at),
  index("idx_pings_deleted_expires")
    .on(table.expires_at, table.id)
    .where(sql`${table.deleted_at} IS NOT NULL`),
  uniqueIndex("idx_pings_attachment")
    .on(table.attachment_id)
    .where(sql`${table.attachment_id} IS NOT NULL`),
  check("pings_type_check", sql`${table.type} IN ('image', 'video', 'text', 'voice')`),
  check(
    "pings_audience_type_check",
    sql`${table.audience_type} IN ('friends', 'circle', 'selected')`
  )
]);

export const pingAudienceTable = sqliteTable("ping_audience", {
  ping_id: text().notNull().references(() => pingsTable.id, { onDelete: "cascade" }),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" })
}, (table) => [
  primaryKey({ columns: [table.ping_id, table.user_id] }),
  index("idx_ping_audience_user_ping").on(table.user_id, table.ping_id)
]);

export const pingViewsTable = sqliteTable("ping_views", {
  ping_id: text().notNull().references(() => pingsTable.id, { onDelete: "cascade" }),
  viewer_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  viewed_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.ping_id, table.viewer_id] })
]);

export const pingReactionsTable = sqliteTable("ping_reactions", {
  ping_id: text().notNull().references(() => pingsTable.id, { onDelete: "cascade" }),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  emoji: text().notNull(),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.ping_id, table.user_id] })
]);

export const pingCreationEventsTable = sqliteTable("ping_creation_events", {
  ping_id: text().primaryKey(),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull()
}, (table) => [
  index("idx_ping_creation_events_owner_created").on(table.owner_id, table.created_at),
  index("idx_ping_creation_events_cleanup").on(table.created_at, table.ping_id)
]);

export const pingUploadsTable = sqliteTable("ping_uploads", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  type: text().notNull(),
  mime_type: text().notNull(),
  r2_key: text().notNull().unique(),
  thumb_r2_key: text(),
  expected_size_bytes: int().notNull(),
  size_bytes: int(),
  width: int(),
  height: int(),
  blur_hash: text(),
  duration_ms: int(),
  status: text().notNull().default("pending"),
  uploaded_at: int(),
  thumb_uploaded_at: int(),
  expires_at: int().notNull(),
  ping_id: text().unique().references(() => pingsTable.id, { onDelete: "cascade" })
}, (table) => [
  index("idx_ping_uploads_owner_expiry").on(table.owner_id, table.expires_at),
  index("idx_ping_uploads_ping").on(table.ping_id),
  index("idx_ping_uploads_owner_status_expiry").on(
    table.owner_id,
    table.status,
    table.expires_at
  ),
  index("idx_ping_uploads_cleanup")
    .on(table.expires_at, table.id)
    .where(sql`${table.ping_id} IS NULL`),
  check("ping_uploads_type_check", sql`${table.type} IN ('image', 'video', 'voice')`),
  check("ping_uploads_status_check", sql`${table.status} IN ('pending', 'uploaded')`),
  check("ping_uploads_size_check", sql`${table.expected_size_bytes} > 0`)
]);

export const pingMutesTable = sqliteTable("ping_mutes", {
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.user_id, table.owner_id] }),
  check("ping_mutes_no_self_mute", sql`${table.user_id} <> ${table.owner_id}`)
]);

// This project had no reports table to rebuild; keep the first report target
// constrained to pings until other reportable targets are implemented.
export const reportsTable = sqliteTable("reports", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  reporter_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  target_type: text().notNull(),
  target_id: text().notNull(),
  reason: text().notNull(),
  created_at: int().notNull()
}, (table) => [
  index("idx_reports_target").on(table.target_type, table.target_id),
  index("idx_reports_reporter_created").on(table.reporter_id, table.created_at),
  check("reports_target_type_check", sql`${table.target_type} IN ('ping')`)
]);

// Notes use note-level optimistic concurrency: version is the token the client
// sends back. body is plain text for 'text' notes and JSON
// {"items":[{id,text,checked}]} for 'checklist' notes.
//
// FTS5 (notes_fts), the friends-only/owner-only share triggers, the 10-image
// cap, the unpin-on-revoke trigger and messages.note_id are raw-SQL concerns
// in 0002_notes.sql. Drizzle models tables, checks and indexes here.
export const notesTable = sqliteTable("notes", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  owner_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  title: text(),
  body: text().notNull().default(""),
  created_at: int().notNull(),
  updated_at: int().notNull(),
  content_type: text().notNull().default("text"),
  // Denormalised card text so the grid never loads full bodies.
  preview: text().notNull().default(""),
  color: text().notNull().default("default"),
  version: int().notNull().default(1),
  trashed_at: int(),
  purge_after: int(),
  // Plain text extracted from title + body; FTS5 indexes this, not raw JSON.
  search_text: text().notNull().default(""),
  last_edited_by: text().references(() => usersTable.id, { onDelete: "set null" })
}, (table) => [
  index("idx_notes_owner_updated").on(table.owner_id, table.updated_at),
  index("idx_notes_purge").on(table.purge_after)
    .where(sql`${table.purge_after} IS NOT NULL`),
  check(
    "notes_content_type_check",
    sql`${table.content_type} IN ('text', 'checklist')`
  ),
  check(
    "notes_color_check",
    sql`${table.color} IN ('default', 'yellow', 'green', 'blue', 'pink', 'purple')`
  ),
  check("notes_version_check", sql`${table.version} >= 1`),
  check("notes_preview_len_check", sql`length(${table.preview}) <= 500`),
  check(
    "notes_checklist_shape_check",
    sql`${table.content_type} <> 'checklist' OR (
      json_valid(${table.body}) = 1
      AND COALESCE(json_type(${table.body}, '$.items'), '') = 'array'
    )`
  ),
  check(
    "notes_trash_pair_check",
    sql`(
      (${table.trashed_at} IS NULL) = (${table.purge_after} IS NULL)
      AND (${table.purge_after} IS NULL OR ${table.purge_after} > ${table.trashed_at})
    )`
  ),
  // Leave headroom under D1's 2 MiB per-row limit.
  check(
    "notes_row_size_check",
    sql`length(CAST(${table.body} AS BLOB))
      + length(CAST(${table.preview} AS BLOB))
      + length(CAST(${table.search_text} AS BLOB)) <= 1048576`
  )
]);

export const noteAttachmentsTable = sqliteTable("note_attachments", {
  note_id: text().notNull().references(() => notesTable.id, { onDelete: "cascade" }),
  attachment_id: text().notNull().references(() => attachmentsTable.id, { onDelete: "cascade" }),
  sort_order: int().notNull().default(0),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.note_id, table.attachment_id] }),
  index("idx_note_attachments_attachment").on(table.attachment_id),
  index("idx_note_attachments_order").on(table.note_id, table.sort_order),
  check("note_attachments_sort_check", sql`${table.sort_order} >= 0`)
]);

// One effective grant per recipient. Ownership is implicit, so the owner never
// has a row here. source_chat_id is a conversations(id) FK in the SQL
// migration; the chat tables are not modelled in this file yet.
export const noteSharesTable = sqliteTable("note_shares", {
  note_id: text().notNull().references(() => notesTable.id, { onDelete: "cascade" }),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  permission: text().notNull(),
  source: text().notNull(),
  source_chat_id: text(),
  shared_by: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  created_at: int().notNull(),
  updated_at: int().notNull(),
  seen_at: int(),
  hidden_at: int(),
  revoked_at: int()
}, (table) => [
  primaryKey({ columns: [table.note_id, table.user_id] }),
  index("idx_note_shares_user_updated").on(table.user_id, table.updated_at),
  index("idx_note_shares_note").on(table.note_id, table.revoked_at),
  index("idx_note_shares_unseen").on(table.user_id, table.note_id)
    .where(sql`${table.seen_at} IS NULL
      AND ${table.hidden_at} IS NULL
      AND ${table.revoked_at} IS NULL`),
  check("note_shares_permission_check", sql`${table.permission} IN ('view', 'edit')`),
  check("note_shares_source_check", sql`${table.source} IN ('direct', 'chat')`),
  check("note_shares_no_self_share", sql`${table.user_id} <> ${table.shared_by}`)
]);

// Pins belong to the viewer, not the note.
export const notePinsTable = sqliteTable("note_pins", {
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  note_id: text().notNull().references(() => notesTable.id, { onDelete: "cascade" }),
  pinned_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.user_id, table.note_id] }),
  index("idx_note_pins_note").on(table.note_id)
]);

// Tombstones outlive the note row so offline clients learn about a purge.
// note_id deliberately has no FK.
export const noteTombstonesTable = sqliteTable("note_tombstones", {
  note_id: text().notNull(),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  deleted_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.note_id, table.user_id] }),
  index("idx_note_tombstones_sync").on(table.user_id, table.deleted_at)
]);

// Outbox for R2 objects; D1 and R2 cannot share a transaction.
export const r2DeletionsTable = sqliteTable("r2_deletions", {
  r2_key: text().primaryKey().notNull(),
  queued_at: int().notNull(),
  attempts: int().notNull().default(0),
  last_error: text()
}, (table) => [
  index("idx_r2_deletions_queue").on(table.queued_at),
  check("r2_deletions_attempts_check", sql`${table.attempts} >= 0`)
]);

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

// A single notification event. One row per event (e.g. one mention, one new
// direct message, one system announcement). Fan-out to many recipients is
// modelled in notification_recipients so a broadcast is still one logical row.
export const notificationsTable = sqliteTable("notifications", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  type: text().notNull(),
  actor_id: text().references(() => usersTable.id, { onDelete: "set null" }),
  target_conversation_id: text(),
  title: text().notNull(),
  body: text(),
  // Arbitrary JSON metadata (deep link, image, reply-to, etc.).
  data: text().notNull().default("{}"),
  priority: text().notNull().default("normal"),
  created_at: int().notNull(),
  expires_at: int()
}, (table) => [
  index("idx_notifications_type_created").on(table.type, table.created_at),
  index("idx_notifications_conversation").on(table.target_conversation_id),
  check(
    "notifications_type_check",
    sql`${table.type} IN ('mention', 'message', 'reaction', 'follow', 'system', 'reminder', 'invite')`
  ),
  check(
    "notifications_priority_check",
    sql`${table.priority} IN ('low', 'normal', 'high', 'urgent')`
  )
]);

// Per-recipient delivery and read state. This is what makes notifications
// addressable per user: each recipient tracks whether they've read it and
// which channels have already delivered it.
export const notificationRecipientsTable = sqliteTable("notification_recipients", {
  notification_id: text().notNull().references(() => notificationsTable.id, { onDelete: "cascade" }),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  read_at: int(),
  // Channels that have successfully delivered for this recipient.
  delivered_channels: text().notNull().default("[]"),
  created_at: int().notNull()
}, (table) => [
  primaryKey({ columns: [table.notification_id, table.user_id] }),
  index("idx_notification_recipients_user_read").on(table.user_id, table.read_at),
  index("idx_notification_recipients_user_created").on(table.user_id, table.created_at)
]);

// Per-user channel and category opt-in preferences.
export const notificationPreferencesTable = sqliteTable("notification_preferences", {
  user_id: text().primaryKey().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  in_app: int().notNull().default(1),
  push: int().notNull().default(1),
  email: int().notNull().default(0),
  sms: int().notNull().default(0),
  mention: int().notNull().default(1),
  message: int().notNull().default(1),
  reaction: int().notNull().default(1),
  follow: int().notNull().default(1),
  system: int().notNull().default(1),
  reminder: int().notNull().default(1),
  updated_at: int().notNull()
});

// FCM device tokens per user for push notification delivery.
export const deviceTokensTable = sqliteTable("device_tokens", {
  token: text().primaryKey().notNull(),
  user_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  platform: text().notNull().default("android"),
  created_at: int().notNull(),
  updated_at: int().notNull()
}, (table) => [
  index("idx_device_tokens_user").on(table.user_id),
  check("device_tokens_platform_check", sql`${table.platform} IN ('android', 'ios', 'web')`)
]);


export const chatThemesTable = sqliteTable("chat_themes", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  slug: text().notNull().unique(),
  name: text().notNull(),
  status: text().notNull().default("draft"),
  is_premium: int().notNull().default(0),
  sort_order: int().notNull().default(0),
  config: text().notNull(),
  wallpaper_key: text(),
  preview_key: text(),
  created_by: text().references(() => usersTable.id, { onDelete: "set null" }),
  created_at: int().notNull(),
  updated_at: int().notNull(),
  published_at: int()
}, (table) => [
  check("chat_themes_status_check", sql`${table.status} IN ('draft', 'published', 'archived')`)
]);

export const appMetaTable = sqliteTable("app_meta", {
  key: text().primaryKey().notNull(),
  value: text().notNull()
});

export const appReleasesTable = sqliteTable("app_releases", {
  id: text().primaryKey().notNull(),
  version_code: int().notNull().unique(),
  version_name: text().notNull(),
  min_supported_version_code: int().notNull(),
  apk_key: text().notNull().unique(),
  // When set, the APK lives on an external (GitHub release) URL instead of R2.
  source_url: text(),
  sha256: text().notNull(),
  size_bytes: int().notNull(),
  notes: text().notNull().default("[]"),
  is_active: int().notNull().default(0),
  created_at: int().notNull()
}, (table) => [
  index("idx_app_releases_active_version")
    .on(table.is_active, table.version_code),
  check(
    "app_releases_min_version_check",
    sql`${table.min_supported_version_code} >= 0
      AND ${table.min_supported_version_code} <= ${table.version_code}`
  ),
  check("app_releases_size_check", sql`${table.size_bytes} > 0`),
  check("app_releases_active_check", sql`${table.is_active} IN (0, 1)`),
  check("app_releases_notes_json_check", sql`json_valid(${table.notes}) = 1`)
]);

export const themeAuditLogTable = sqliteTable("theme_audit_log", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  admin_id: text().notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  action: text().notNull(),
  theme_id: text().references(() => chatThemesTable.id, { onDelete: "set null" }),
  created_at: int().notNull()
});
