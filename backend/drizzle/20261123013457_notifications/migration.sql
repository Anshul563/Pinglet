CREATE TABLE `notification_preferences` (
	`user_id` text PRIMARY KEY,
	`in_app` integer DEFAULT 1 NOT NULL,
	`push` integer DEFAULT 1 NOT NULL,
	`email` integer DEFAULT 0 NOT NULL,
	`sms` integer DEFAULT 0 NOT NULL,
	`mention` integer DEFAULT 1 NOT NULL,
	`message` integer DEFAULT 1 NOT NULL,
	`reaction` integer DEFAULT 1 NOT NULL,
	`follow` integer DEFAULT 1 NOT NULL,
	`system` integer DEFAULT 1 NOT NULL,
	`reminder` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_notification_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification_recipients` (
	`notification_id` text NOT NULL,
	`user_id` text NOT NULL,
	`read_at` integer,
	`delivered_channels` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `notification_recipients_pk` PRIMARY KEY(`notification_id`, `user_id`),
	CONSTRAINT `fk_notification_recipients_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_notification_recipients_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY,
	`type` text NOT NULL,
	`actor_id` text,
	`target_conversation_id` text,
	`title` text NOT NULL,
	`body` text,
	`data` text DEFAULT '{}' NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer,
	CONSTRAINT `fk_notifications_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE SET NULL,
	CONSTRAINT "notifications_type_check" CHECK("type" IN ('mention', 'message', 'reaction', 'follow', 'system', 'reminder', 'invite')),
	CONSTRAINT "notifications_priority_check" CHECK("priority" IN ('low', 'normal', 'high', 'urgent'))
);
--> statement-breakpoint
CREATE INDEX `idx_notification_recipients_user_read` ON `notification_recipients` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `idx_notification_recipients_user_created` ON `notification_recipients` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_notifications_type_created` ON `notifications` (`type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_notifications_conversation` ON `notifications` (`target_conversation_id`);