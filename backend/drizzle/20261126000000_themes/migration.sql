CREATE TABLE `chat_themes` (
  `id` text PRIMARY KEY NOT NULL,
  `slug` text NOT NULL UNIQUE,
  `name` text NOT NULL,
  `status` text NOT NULL DEFAULT 'draft',
  `is_premium` integer NOT NULL DEFAULT 0,
  `sort_order` integer NOT NULL DEFAULT 0,
  `config` text NOT NULL CHECK (length(`config`) <= 20000),
  `wallpaper_key` text,
  `preview_key` text,
  `created_by` text REFERENCES `users`(`id`) ON DELETE SET NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  `published_at` integer,
  CONSTRAINT `chat_themes_status_check` CHECK (`status` IN ('draft', 'published', 'archived'))
);

CREATE TABLE `app_meta` (
  `key` text PRIMARY KEY NOT NULL,
  `value` text NOT NULL
);

INSERT INTO `app_meta` (`key`, `value`) VALUES ('themes_version', '1');

CREATE TABLE `theme_audit_log` (
  `id` text PRIMARY KEY NOT NULL,
  `admin_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `action` text NOT NULL,
  `theme_id` text REFERENCES `chat_themes`(`id`) ON DELETE SET NULL,
  `created_at` integer NOT NULL
);

ALTER TABLE `profiles` ADD COLUMN `chat_theme_id` text REFERENCES `chat_themes`(`id`) ON DELETE SET NULL;

CREATE INDEX `idx_chat_themes_status_sort` ON `chat_themes` (`status`, `sort_order`);
