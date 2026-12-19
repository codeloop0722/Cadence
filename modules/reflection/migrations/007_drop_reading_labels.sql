-- Labels are read from the first line of the body; no separate columns are needed.
ALTER TABLE reflections DROP COLUMN title;
ALTER TABLE reflections DROP COLUMN summary;
