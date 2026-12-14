-- The privacy columns existed in production but had no migration; add them so
-- fresh databases match the schema before the data normalisation below.
ALTER TABLE `profiles` ADD COLUMN `find_me` text NOT NULL DEFAULT 'everyone';
ALTER TABLE `profiles` ADD COLUMN `friend_requests` text NOT NULL DEFAULT 'everyone';

CREATE TABLE `friend_requests` (
  `id` text PRIMARY KEY NOT NULL,
  `sender_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `recipient_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE CASCADE,
  `pair_key` text NOT NULL,
  `status` text DEFAULT 'pending' NOT NULL,
  `created_at` integer NOT NULL,
  `responded_at` integer,
  `notification_id` text,
  CONSTRAINT `friend_requests_no_self` CHECK (`sender_id` <> `recipient_id`),
  CONSTRAINT `friend_requests_status_check` CHECK (`status` IN ('pending', 'accepted', 'declined', 'cancelled'))
);

CREATE UNIQUE INDEX `idx_friend_requests_pending_pair`
  ON `friend_requests` (`pair_key`)
  WHERE `status` = 'pending';

CREATE INDEX `idx_friend_requests_recipient`
  ON `friend_requests` (`recipient_id`, `status`, `created_at`);

CREATE INDEX `idx_friend_requests_sender`
  ON `friend_requests` (`sender_id`, `status`, `created_at`);

-- Privacy is now a binary everyone/nobody choice. Fold the retired middle
-- tier into the default so the client never sees an option it cannot show.
UPDATE `profiles` SET `find_me` = 'everyone'
  WHERE `find_me` = 'friends_of_friends';
UPDATE `profiles` SET `friend_requests` = 'everyone'
  WHERE `friend_requests` = 'friends_of_friends';
