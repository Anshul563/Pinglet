CREATE TABLE `chat_images` (
  `id` text PRIMARY KEY NOT NULL,
  `conversation_id` text NOT NULL REFERENCES `chat_conversations`(`id`) ON DELETE CASCADE,
  `uploader_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `message_id` text,
  `client_message_id` text,
  `r2_key` text NOT NULL UNIQUE,
  `mime_type` text NOT NULL,
  `size_bytes` integer NOT NULL,
  `width` integer,
  `height` integer,
  `created_at` integer NOT NULL,
  `seen_at` integer,
  `deleted_at` integer
);

CREATE INDEX `idx_chat_images_conversation`
ON `chat_images` (`conversation_id`, `created_at`);

CREATE INDEX `idx_chat_images_message`
ON `chat_images` (`message_id`);
