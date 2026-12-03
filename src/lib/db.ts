import "server-only";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const globalDb = globalThis as typeof globalThis & { appDatabase?: Database.Database };

export function getDatabase(): Database.Database {
  if (!globalDb.appDatabase) {
    const path = resolve(process.env.SQLITE_PATH ?? "./data/app.sqlite");
    mkdirSync(dirname(path), { recursive: true });
    const db = new Database(path);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    globalDb.appDatabase = db;
  }
  return globalDb.appDatabase;
}
