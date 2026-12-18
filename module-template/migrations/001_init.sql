CREATE TABLE example_notes (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX example_notes_user_idx ON example_notes(user_id, created_at);
