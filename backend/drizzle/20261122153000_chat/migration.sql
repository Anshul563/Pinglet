CREATE TABLE `chat_conversations` (
  `id` text PRIMARY KEY NOT NULL,
  `direct_key` text NOT NULL UNIQUE,
  `created_by` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `created_at` integer NOT NULL
);

CREATE TABLE `chat_participants` (
  `conversation_id` text NOT NULL REFERENCES `chat_conversations`(`id`) ON DELETE CASCADE,
  `user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `joined_at` integer NOT NULL,
  PRIMARY KEY (`conversation_id`, `user_id`)
);

CREATE INDEX `idx_chat_participants_user`
ON `chat_participants` (`user_id`, `conversation_id`);
