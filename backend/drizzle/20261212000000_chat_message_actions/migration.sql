CREATE TABLE `chat_message_hides` (
  `conversation_id` text NOT NULL REFERENCES `chat_conversations`(`id`) ON DELETE CASCADE,
  `message_id` text NOT NULL,
  `user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `hidden_at` integer NOT NULL,
  PRIMARY KEY (`message_id`, `user_id`)
);

CREATE INDEX `idx_chat_message_hides_user`
ON `chat_message_hides` (`user_id`, `conversation_id`);
