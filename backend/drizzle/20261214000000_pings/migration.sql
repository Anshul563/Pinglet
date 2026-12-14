CREATE TABLE `pings` (
  `id` text PRIMARY KEY NOT NULL,
  `owner_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `type` text NOT NULL CHECK (`type` IN ('image', 'video', 'text', 'voice')),
  `body` text,
  `bg` text,
  `attachment_id` text,
  `thumb_key` text,
  `audience_type` text NOT NULL CHECK (`audience_type` IN ('friends', 'circle', 'selected')),
  `circle_id` text,
  `created_at` integer NOT NULL,
  `expires_at` integer NOT NULL,
  `deleted_at` integer
);

CREATE INDEX `idx_pings_owner_expires`
  ON `pings` (`owner_id`, `expires_at`);
CREATE INDEX `idx_pings_expires`
  ON `pings` (`expires_at`);
CREATE UNIQUE INDEX `idx_pings_attachment`
  ON `pings` (`attachment_id`)
  WHERE `attachment_id` IS NOT NULL;

CREATE TABLE `ping_audience` (
  `ping_id` text NOT NULL REFERENCES `pings`(`id`) ON DELETE CASCADE,
  `user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  PRIMARY KEY (`ping_id`, `user_id`)
);

CREATE INDEX `idx_ping_audience_user_ping`
  ON `ping_audience` (`user_id`, `ping_id`);

CREATE TABLE `ping_views` (
  `ping_id` text NOT NULL REFERENCES `pings`(`id`) ON DELETE CASCADE,
  `viewer_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `viewed_at` integer NOT NULL,
  PRIMARY KEY (`ping_id`, `viewer_id`)
);

CREATE TABLE `ping_reactions` (
  `ping_id` text NOT NULL REFERENCES `pings`(`id`) ON DELETE CASCADE,
  `user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `emoji` text NOT NULL,
  `created_at` integer NOT NULL,
  PRIMARY KEY (`ping_id`, `user_id`)
);

CREATE TABLE `ping_uploads` (
  `id` text PRIMARY KEY NOT NULL,
  `owner_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `type` text NOT NULL CHECK (`type` IN ('image', 'video', 'voice')),
  `mime_type` text NOT NULL,
  `r2_key` text NOT NULL UNIQUE,
  `expected_size_bytes` integer NOT NULL CHECK (`expected_size_bytes` > 0),
  `size_bytes` integer,
  `width` integer,
  `height` integer,
  `duration_ms` integer,
  `status` text NOT NULL DEFAULT 'pending' CHECK (`status` IN ('pending', 'uploaded')),
  `uploaded_at` integer,
  `expires_at` integer NOT NULL,
  `ping_id` text UNIQUE REFERENCES `pings`(`id`) ON DELETE CASCADE
);

CREATE INDEX `idx_ping_uploads_owner_expiry`
  ON `ping_uploads` (`owner_id`, `expires_at`);
CREATE INDEX `idx_ping_uploads_ping`
  ON `ping_uploads` (`ping_id`);

CREATE TABLE `ping_mutes` (
  `user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `owner_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `created_at` integer NOT NULL,
  PRIMARY KEY (`user_id`, `owner_id`),
  CHECK (`user_id` <> `owner_id`)
);

CREATE TABLE `reports` (
  `id` text PRIMARY KEY NOT NULL,
  `reporter_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `target_type` text NOT NULL CHECK (`target_type` IN ('ping')),
  `target_id` text NOT NULL,
  `reason` text NOT NULL,
  `created_at` integer NOT NULL
);

CREATE INDEX `idx_reports_target`
  ON `reports` (`target_type`, `target_id`);
CREATE INDEX `idx_reports_reporter_created`
  ON `reports` (`reporter_id`, `created_at`);
