-- P3: user-controlled status and a full-text index of current writing only.
-- Historical anchor_versions remain append-only snapshots and are not indexed.
ALTER TABLE anchors ADD COLUMN status TEXT NOT NULL DEFAULT '未验证'
  CHECK (status IN ('未验证', '验证中', '已确认', '已放弃'));

ALTER TABLE anchors ADD COLUMN status_changed_at TEXT;

CREATE VIRTUAL TABLE reflection_search USING fts5(
  body,
  user_id UNINDEXED,
  kind UNINDEXED,
  source_id UNINDEXED,
  tokenize = 'trigram'
);

-- A reflection's index row changes only when its original body changes.
CREATE TRIGGER reflections_search_insert
AFTER INSERT ON reflections
BEGIN
  INSERT INTO reflection_search(body, user_id, kind, source_id)
  VALUES (NEW.body, NEW.user_id, 'reflection', NEW.id);
END;

CREATE TRIGGER reflections_search_update
AFTER UPDATE OF body ON reflections
WHEN NEW.body IS NOT OLD.body
BEGIN
  DELETE FROM reflection_search
   WHERE kind = 'reflection' AND source_id = OLD.id AND user_id = OLD.user_id;
  INSERT INTO reflection_search(body, user_id, kind, source_id)
  VALUES (NEW.body, NEW.user_id, 'reflection', NEW.id);
END;

CREATE TRIGGER reflections_search_delete
AFTER DELETE ON reflections
BEGIN
  DELETE FROM reflection_search
   WHERE kind = 'reflection' AND source_id = OLD.id AND user_id = OLD.user_id;
END;

-- Creating the anchor inserts v1 while current_version_no is already 1, so it
-- is indexed. Later appended versions are not current when inserted and are
-- indexed by the pointer trigger below in the same transaction.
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

-- Backfill only what exists now: reflections and each anchor's current version.
INSERT INTO reflection_search(body, user_id, kind, source_id)
SELECT body, user_id, 'reflection', id FROM reflections;

INSERT INTO reflection_search(body, user_id, kind, source_id)
SELECT v.body, a.user_id, 'anchor', a.id
  FROM anchors a
  JOIN anchor_versions v
    ON v.anchor_id = a.id AND v.user_id = a.user_id
   AND v.version_no = a.current_version_no;
