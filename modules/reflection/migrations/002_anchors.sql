CREATE TABLE anchors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  reflection_id TEXT NOT NULL REFERENCES reflections(id) ON DELETE RESTRICT,
  current_version_no INTEGER NOT NULL DEFAULT 1 CHECK (
    typeof(current_version_no) = 'integer' AND current_version_no >= 1
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (id, user_id)
);

CREATE INDEX anchors_user_created
  ON anchors (user_id, created_at DESC);

CREATE INDEX anchors_user_reflection
  ON anchors (user_id, reflection_id);

CREATE TABLE anchor_versions (
  anchor_id TEXT NOT NULL,
  version_no INTEGER NOT NULL CHECK (
    typeof(version_no) = 'integer' AND version_no >= 1
  ),
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (anchor_id, version_no),
  FOREIGN KEY (anchor_id, user_id)
    REFERENCES anchors(id, user_id) ON DELETE CASCADE
);

CREATE INDEX anchor_versions_user_anchor
  ON anchor_versions (user_id, anchor_id, version_no DESC);

-- Editing appends a row and moves anchors.current_version_no. A version
-- snapshot can never be rewritten in place; only deleting its owning anchor
-- removes the history.
CREATE TRIGGER anchor_versions_append_only
BEFORE UPDATE ON anchor_versions
BEGIN
  SELECT RAISE(ABORT, 'anchor versions are append-only');
END;
