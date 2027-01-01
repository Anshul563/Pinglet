CREATE INDEX IF NOT EXISTS `idx_chat_images_active_cleanup`
  ON `chat_images` (`created_at`, `id`) WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_chat_images_deleted`
  ON `chat_images` (`deleted_at`, `id`) WHERE `deleted_at` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_pings_deleted_expires`
  ON `pings` (`expires_at`, `id`) WHERE `deleted_at` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ping_uploads_cleanup`
  ON `ping_uploads` (`expires_at`, `id`) WHERE `ping_id` IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ping_uploads_owner_status_expiry`
  ON `ping_uploads` (`owner_id`, `status`, `expires_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_ping_creation_events_cleanup`
  ON `ping_creation_events` (`created_at`, `ping_id`);
