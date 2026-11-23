CREATE TABLE `device_tokens` (
	`token` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`platform` text DEFAULT 'android' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_device_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
	CONSTRAINT "device_tokens_platform_check" CHECK("platform" IN ('android', 'ios', 'web'))
);
--> statement-breakpoint
CREATE INDEX `idx_device_tokens_user` ON `device_tokens` (`user_id`);
