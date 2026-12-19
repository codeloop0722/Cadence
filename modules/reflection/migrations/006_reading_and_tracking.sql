-- P7: reading labels for reflections and an append-only log of user status changes.
ALTER TABLE reflections ADD COLUMN title TEXT;
ALTER TABLE reflections ADD COLUMN summary TEXT;

CREATE TABLE anchor_status_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anchor_id TEXT NOT NULL REFERENCES anchors(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('未验证', '验证中', '已确认', '已放弃')),
  changed_at TEXT NOT NULL
);

CREATE INDEX anchor_status_events_user_time
  ON anchor_status_events (user_id, changed_at DESC);

CREATE INDEX anchor_status_events_anchor_time
  ON anchor_status_events (anchor_id, changed_at DESC);

-- Keep the last known manual state for existing data. Older rows did not store
-- a full transition history, so the first event starts from an unknown state.
INSERT INTO anchor_status_events (anchor_id, user_id, from_status, to_status, changed_at)
SELECT id, user_id, NULL, status, COALESCE(status_changed_at, created_at)
  FROM anchors;
