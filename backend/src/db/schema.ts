import { sql } from "drizzle-orm";
import {
  check,
  index,
  int,
  primaryKey,
  sqliteTable,
  text
} from "drizzle-orm/sqlite-core";

export const usersTable = sqliteTable("users", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  first_name: text().notNull(),
  last_name: text().notNull(),
  age: int().notNull(),
  email: text().notNull().unique(),
  password_hash: text().notNull(),
  role: text().notNull().$default(() => "user")
}, (table) => [
  check("users_role_check", sql`${table.role} IN ('user', 'admin')`)
]);

export const profilesTable = sqliteTable("profiles", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  user_id: text().notNull().references(() => usersTable.id),
  bio: text(),
  avatar_key: text(),
  status: text().notNull().default("free"),
  status_until: int(),
  created_at: int().notNull()
}, (table) => [
  check("profiles_status_check", sql`${table.status} IN ('free', 'busy', 'sleeping')`)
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
