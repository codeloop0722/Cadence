-- Node ②: the core owns module registration and applies each module's
-- migrations. 001_core_auth.sql is already applied and is never edited.
CREATE TABLE modules (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  version       TEXT NOT NULL,
  core          TEXT NOT NULL,
  api_prefix    TEXT NOT NULL,
  data_file     TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('discovered', 'invalid', 'enabled', 'disabled')),
  error         TEXT NULL,
  discovered_at TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX modules_state_idx ON modules(state);

-- Intentionally no foreign key to modules: uninstall forgets the registration
-- but keeps this history, and only purge removes it explicitly.
CREATE TABLE module_migrations (
  module_id  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  filename   TEXT NOT NULL,
  checksum   TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (module_id, version)
);

CREATE INDEX module_migrations_module_idx ON module_migrations(module_id);
