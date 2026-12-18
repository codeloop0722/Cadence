CREATE TABLE reflections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX reflections_user_created
  ON reflections (user_id, created_at DESC);

CREATE TABLE dimensions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE CHECK (
    length(trim(name)) > 0 AND length(trim(name)) <= 40
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, name)
);

CREATE INDEX dimensions_user_name
  ON dimensions (user_id, name);

CREATE TABLE reflection_dimensions (
  reflection_id TEXT NOT NULL REFERENCES reflections(id) ON DELETE CASCADE,
  dimension_id TEXT NOT NULL REFERENCES dimensions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  PRIMARY KEY (reflection_id, dimension_id)
);

CREATE INDEX reflection_dimensions_user_dimension
  ON reflection_dimensions (user_id, dimension_id);

CREATE INDEX reflection_dimensions_reflection
  ON reflection_dimensions (reflection_id);
