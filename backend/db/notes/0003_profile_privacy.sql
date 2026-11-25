-- 0003_profile_privacy.sql
-- Privacy settings for profile discoverability and friend requests.

PRAGMA foreign_keys = ON;

ALTER TABLE profiles ADD COLUMN find_me TEXT NOT NULL DEFAULT 'everyone'
  CHECK (find_me IN ('everyone', 'friends_of_friends', 'nobody'));

ALTER TABLE profiles ADD COLUMN friend_requests TEXT NOT NULL DEFAULT 'everyone'
  CHECK (friend_requests IN ('everyone', 'friends_of_friends', 'nobody'));
