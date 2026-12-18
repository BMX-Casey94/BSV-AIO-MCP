import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_PATH = join(dirname(fileURLToPath(import.meta.url)), "schema.sql");

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbPath !== ":memory:") {
    // Keep journal_mode=DELETE so finished snapshot files are single self-contained
    // SQLite files with no -wal/-shm sidecars required when reopened read-only.
    db.exec("PRAGMA journal_mode = DELETE;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }
  db.exec(readFileSync(SCHEMA_PATH, "utf8"));
  return db;
}

/**
 * Query-only handle for the serving path: after ingest the server needs no writes, and a
 * read-only connection makes a write through the tool surface physically impossible.
 */
export function openDatabaseReadonly(dbPath: string): DatabaseSync {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec("PRAGMA query_only = ON;");
  return db;
}
