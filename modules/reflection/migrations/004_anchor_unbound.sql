-- P3.5: an anchor may live without a reflection after it is moved out.
-- It still has exactly one owner (nullable), never multiple bindings.
--
-- The kernel runs a pending migration with PRAGMA foreign_keys = OFF outside
-- this transaction and checks PRAGMA foreign_key_check before committing.
-- That matters here: dropping the old anchors table with foreign_keys ON
-- would cascade into anchor_versions. The versions table is not rebuilt or
-- touched, so every snapshot survives this ownership-only change.
DROP TRIGGER IF EXISTS anchor_versions_search_insert;
DROP TRIGGER IF EXISTS anchors_search_current;
DROP TRIGGER IF EXISTS anchors_search_delete;

CREATE TABLE anchors_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  reflection_id TEXT REFERENCES reflections(id) ON DELETE RESTRICT,
  current_version_no INTEGER NOT NULL DEFAULT 1 CHECK (
    typeof(current_version_no) = 'integer' AND current_version_no >= 1
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT '未验证'
    CHECK (status IN ('未验证', '验证中', '已确认', '已放弃')),
  status_changed_at TEXT,
  UNIQUE (id, user_id)
);

INSERT INTO anchors_new
  (id, user_id, reflection_id, current_version_no, created_at, updated_at, status, status_changed_at)
SELECT id, user_id, reflection_id, current_version_no, created_at, updated_at, status, status_changed_at
  FROM anchors;

DROP TABLE anchors;
ALTER TABLE anchors_new RENAME TO anchors;

CREATE INDEX anchors_user_created
  ON anchors (user_id, created_at DESC);

CREATE INDEX anchors_user_reflection
  ON anchors (user_id, reflection_id);

-- Keep the P3 full-text index contracts after rebuilding the anchors table.
CREATE TRIGGER anchor_versions_search_insert
AFTER INSERT ON anchor_versions
WHEN EXISTS (
  SELECT 1 FROM anchors a
   WHERE a.id = NEW.anchor_id AND a.user_id = NEW.user_id
     AND a.current_version_no = NEW.version_no
)
BEGIN
  INSERT INTO reflection_search(body, user_id, kind, source_id)
  VALUES (NEW.body, NEW.user_id, 'anchor', NEW.anchor_id);
END;

CREATE TRIGGER anchors_search_current
AFTER UPDATE OF current_version_no ON anchors
WHEN NEW.current_version_no IS NOT OLD.current_version_no
BEGIN
  DELETE FROM reflection_search
   WHERE kind = 'anchor' AND source_id = OLD.id AND user_id = OLD.user_id;
  INSERT INTO reflection_search(body, user_id, kind, source_id)
  SELECT v.body, NEW.user_id, 'anchor', NEW.id
    FROM anchor_versions v
   WHERE v.anchor_id = NEW.id
     AND v.version_no = NEW.current_version_no
     AND v.user_id = NEW.user_id;
END;

CREATE TRIGGER anchors_search_delete
AFTER DELETE ON anchors
BEGIN
  DELETE FROM reflection_search
   WHERE kind = 'anchor' AND source_id = OLD.id AND user_id = OLD.user_id;
END;
