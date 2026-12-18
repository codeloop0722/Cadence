-- P5: archive is a reversible visibility flag, not deletion.
-- Existing rows and restored older backups have no archived_at, so they are active.
ALTER TABLE reflections ADD COLUMN archived_at TEXT;
ALTER TABLE anchors ADD COLUMN archived_at TEXT;
