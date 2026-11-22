CREATE TABLE `attachments` (
	`id` text PRIMARY KEY,
	`owner_id` text NOT NULL,
	`r2_key` text NOT NULL UNIQUE,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`duration_ms` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_attachments_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `blocks` (
	`blocker_id` text NOT NULL,
	`blocked_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `blocks_pk` PRIMARY KEY(`blocker_id`, `blocked_id`),
	CONSTRAINT `fk_blocks_blocker_id_users_id_fk` FOREIGN KEY (`blocker_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_blocks_blocked_id_users_id_fk` FOREIGN KEY (`blocked_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "blocks_no_self_block" CHECK("blocker_id" <> "blocked_id")
);
--> statement-breakpoint
CREATE TABLE `friendships` (
	`user_id` text NOT NULL,
	`friend_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `friendships_pk` PRIMARY KEY(`user_id`, `friend_id`),
	CONSTRAINT `fk_friendships_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_friendships_friend_id_users_id_fk` FOREIGN KEY (`friend_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "friendships_no_self_friend" CHECK("user_id" <> "friend_id")
);
--> statement-breakpoint
CREATE TABLE `note_attachments` (
	`note_id` text NOT NULL,
	`attachment_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `note_attachments_pk` PRIMARY KEY(`note_id`, `attachment_id`),
	CONSTRAINT `fk_note_attachments_note_id_notes_id_fk` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_note_attachments_attachment_id_attachments_id_fk` FOREIGN KEY (`attachment_id`) REFERENCES `attachments`(`id`) ON DELETE CASCADE,
	CONSTRAINT "note_attachments_sort_check" CHECK("sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE `note_pins` (
	`user_id` text NOT NULL,
	`note_id` text NOT NULL,
	`pinned_at` integer NOT NULL,
	CONSTRAINT `note_pins_pk` PRIMARY KEY(`user_id`, `note_id`),
	CONSTRAINT `fk_note_pins_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_note_pins_note_id_notes_id_fk` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `note_shares` (
	`note_id` text NOT NULL,
	`user_id` text NOT NULL,
	`permission` text NOT NULL,
	`source` text NOT NULL,
	`source_chat_id` text,
	`shared_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`seen_at` integer,
	`hidden_at` integer,
	`revoked_at` integer,
	CONSTRAINT `note_shares_pk` PRIMARY KEY(`note_id`, `user_id`),
	CONSTRAINT `fk_note_shares_note_id_notes_id_fk` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_note_shares_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_note_shares_shared_by_users_id_fk` FOREIGN KEY (`shared_by`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "note_shares_permission_check" CHECK("permission" IN ('view', 'edit')),
	CONSTRAINT "note_shares_source_check" CHECK("source" IN ('direct', 'chat')),
	CONSTRAINT "note_shares_no_self_share" CHECK("user_id" <> "shared_by")
);
--> statement-breakpoint
CREATE TABLE `note_tombstones` (
	`note_id` text NOT NULL,
	`user_id` text NOT NULL,
	`deleted_at` integer NOT NULL,
	CONSTRAINT `note_tombstones_pk` PRIMARY KEY(`note_id`, `user_id`),
	CONSTRAINT `fk_note_tombstones_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY,
	`owner_id` text NOT NULL,
	`title` text,
	`body` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`content_type` text DEFAULT 'text' NOT NULL,
	`preview` text DEFAULT '' NOT NULL,
	`color` text DEFAULT 'default' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`trashed_at` integer,
	`purge_after` integer,
	`search_text` text DEFAULT '' NOT NULL,
	`last_edited_by` text,
	CONSTRAINT `fk_notes_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_notes_last_edited_by_users_id_fk` FOREIGN KEY (`last_edited_by`) REFERENCES `users`(`id`) ON DELETE SET NULL,
	CONSTRAINT "notes_content_type_check" CHECK("content_type" IN ('text', 'checklist')),
	CONSTRAINT "notes_color_check" CHECK("color" IN ('default', 'yellow', 'green', 'blue', 'pink', 'purple')),
	CONSTRAINT "notes_version_check" CHECK("version" >= 1),
	CONSTRAINT "notes_preview_len_check" CHECK(length("preview") <= 500),
	CONSTRAINT "notes_checklist_shape_check" CHECK("content_type" <> 'checklist' OR (
      json_valid("body") = 1
      AND COALESCE(json_type("body", '$.items'), '') = 'array'
    )),
	CONSTRAINT "notes_trash_pair_check" CHECK((
      ("trashed_at" IS NULL) = ("purge_after" IS NULL)
      AND ("purge_after" IS NULL OR "purge_after" > "trashed_at")
    )),
	CONSTRAINT "notes_row_size_check" CHECK(length(CAST("body" AS BLOB))
      + length(CAST("preview" AS BLOB))
      + length(CAST("search_text" AS BLOB)) <= 1048576)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`bio` text,
	`avatar_key` text,
	`status` text DEFAULT 'free' NOT NULL,
	`status_until` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_profiles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`),
	CONSTRAINT "profiles_status_check" CHECK("status" IN ('free', 'busy', 'sleeping'))
);
--> statement-breakpoint
CREATE TABLE `r2_deletions` (
	`r2_key` text PRIMARY KEY,
	`queued_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	CONSTRAINT "r2_deletions_attempts_check" CHECK("attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE `usernames` (
	`username` text PRIMARY KEY,
	`user_id` text NOT NULL UNIQUE,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`update_count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_usernames_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "usernames_update_count_check" CHECK("update_count" >= 0),
	CONSTRAINT "usernames_format_check" CHECK("username" = lower("username")
      AND length("username") BETWEEN 3 AND 30)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`age` integer NOT NULL,
	`email` text NOT NULL UNIQUE,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`privacy` text DEFAULT 'public' NOT NULL,
	CONSTRAINT "users_role_check" CHECK("role" IN ('user', 'admin')),
	CONSTRAINT "users_privacy_check" CHECK("privacy" IN ('public', 'private'))
);
--> statement-breakpoint
CREATE INDEX `idx_attachments_owner` ON `attachments` (`owner_id`);--> statement-breakpoint
CREATE INDEX `idx_friendships_friend` ON `friendships` (`friend_id`);--> statement-breakpoint
CREATE INDEX `idx_note_attachments_attachment` ON `note_attachments` (`attachment_id`);--> statement-breakpoint
CREATE INDEX `idx_note_attachments_order` ON `note_attachments` (`note_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_note_pins_note` ON `note_pins` (`note_id`);--> statement-breakpoint
CREATE INDEX `idx_note_shares_user_updated` ON `note_shares` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_note_shares_note` ON `note_shares` (`note_id`,`revoked_at`);--> statement-breakpoint
CREATE INDEX `idx_note_shares_unseen` ON `note_shares` (`user_id`,`note_id`) WHERE "note_shares"."seen_at" IS NULL
      AND "note_shares"."hidden_at" IS NULL
      AND "note_shares"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX `idx_note_tombstones_sync` ON `note_tombstones` (`user_id`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_notes_owner_updated` ON `notes` (`owner_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_notes_purge` ON `notes` (`purge_after`) WHERE "notes"."purge_after" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_r2_deletions_queue` ON `r2_deletions` (`queued_at`);