import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultMigrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../migrations',
);

/** Versions this kernel build knows how to open and migrate. */
export function listCoreMigrationVersions(migrationsDir = defaultMigrationsDir) {
  return fs.readdirSync(migrationsDir)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .map((name) => Number.parseInt(name.slice(0, 3), 10))
    .sort((a, b) => a - b);
}

/**
 * Opens only Cadence's core database. Business modules will receive their own
 * handles from the module manager in a later delivery; they never call this.
 */
export function openCoreDatabase(dataDir, options = {}) {
  const migrationsDir = options.migrationsDir ?? defaultMigrationsDir;
  const now = options.now ?? (() => new Date());
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const dbPath = path.join(dataDir, 'core.db');
  const db = new DatabaseSync(dbPath);
  let closed = false;

  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = FULL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version    INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const migrations = fs.readdirSync(migrationsDir)
      .filter((name) => /^\d{3}_.+\.sql$/.test(name))
      .sort();
    for (const file of migrations) {
      const version = Number.parseInt(file.slice(0, 3), 10);
      const already = db.prepare('SELECT 1 AS ok FROM schema_version WHERE version = ?').get(version);
      if (already) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      db.exec('BEGIN IMMEDIATE;');
      try {
        db.exec(sql);
        db.prepare('INSERT INTO schema_version(version, applied_at) VALUES (?, ?)')
          .run(version, now().toISOString());
        db.exec('COMMIT;');
      } catch (error) {
        try { db.exec('ROLLBACK;'); } catch { /* original error wins */ }
        throw error;
      }
    }
  } catch (error) {
    db.close();
    throw error;
  }

  return {
    db,
    path: dbPath,
    close() {
      if (!closed) {
        closed = true;
        db.close();
      }
    },
  };
}
