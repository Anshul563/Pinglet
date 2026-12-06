CREATE TABLE `app_releases` (
  `id` text PRIMARY KEY NOT NULL,
  `version_code` integer NOT NULL UNIQUE,
  `version_name` text NOT NULL,
  `min_supported_version_code` integer NOT NULL,
  `apk_key` text NOT NULL UNIQUE,
  `sha256` text NOT NULL,
  `size_bytes` integer NOT NULL,
  `notes` text NOT NULL DEFAULT '[]',
  `is_active` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  CONSTRAINT `app_releases_min_version_check` CHECK (
    `min_supported_version_code` >= 0
    AND `min_supported_version_code` <= `version_code`
  ),
  CONSTRAINT `app_releases_size_check` CHECK (`size_bytes` > 0),
  CONSTRAINT `app_releases_active_check` CHECK (`is_active` IN (0, 1)),
  CONSTRAINT `app_releases_notes_json_check` CHECK (json_valid(`notes`) = 1)
);

CREATE INDEX `idx_app_releases_active_version`
  ON `app_releases` (`is_active`, `version_code`);
