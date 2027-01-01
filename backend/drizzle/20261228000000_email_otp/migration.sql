-- Email verification OTP support. Existing accounts predate email verification
-- and are treated as verified so they can keep signing in.
ALTER TABLE `users` ADD COLUMN `email_verified_at` integer;
UPDATE `users`
  SET `email_verified_at` = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE `email_verified_at` IS NULL;

CREATE TABLE `email_otps` (
  `email` text NOT NULL,
  `purpose` text NOT NULL,
  `code_hash` text NOT NULL,
  `expires_at` integer NOT NULL,
  `attempts` integer DEFAULT 0 NOT NULL,
  `created_at` integer NOT NULL,
  CONSTRAINT `email_otps_pk` PRIMARY KEY(`email`, `purpose`),
  CONSTRAINT "email_otps_purpose_check" CHECK(`purpose` IN ('signup', 'password_reset')),
  CONSTRAINT "email_otps_attempts_check" CHECK(`attempts` >= 0)
);

CREATE INDEX `idx_email_otps_expires` ON `email_otps` (`expires_at`);
