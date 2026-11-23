import type { SQLiteDatabase } from "expo-sqlite";

const SCHEMA_VERSION = 1;

/**
 * Initialize connection settings and migrate the catches schema.
 * Mount via SQLiteProvider `onInit`.
 */
export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  const version = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  if (version === null) {
    throw new Error("Could not read the database schema version");
  }
  if (version.user_version > SCHEMA_VERSION) {
    throw new Error("Database schema is newer than this app supports");
  }
  if (version.user_version === SCHEMA_VERSION) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (version.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS catches (
          id TEXT PRIMARY KEY NOT NULL,
          photo_uri TEXT NOT NULL,
          species TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_catches_created_at
          ON catches (created_at DESC);
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
