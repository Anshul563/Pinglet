CREATE TABLE ping_creation_events (
  ping_id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_ping_creation_events_owner_created
  ON ping_creation_events(owner_id, created_at);
