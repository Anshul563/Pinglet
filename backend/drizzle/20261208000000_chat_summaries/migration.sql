ALTER TABLE `chat_conversations` ADD COLUMN `last_message_id` text;
ALTER TABLE `chat_conversations` ADD COLUMN `last_message_text` text;
ALTER TABLE `chat_conversations` ADD COLUMN `last_message_sender_id` text;
ALTER TABLE `chat_conversations` ADD COLUMN `last_message_at` integer;
ALTER TABLE `chat_conversations` ADD COLUMN `summary_synced_at` integer;

ALTER TABLE `chat_participants` ADD COLUMN `last_read_at` integer;
ALTER TABLE `chat_participants` ADD COLUMN `unread_count` integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS `idx_chat_conversations_last_message` ON `chat_conversations` (`last_message_at`);
