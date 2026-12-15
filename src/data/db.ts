import type { SQLiteDatabase } from 'expo-sqlite';

const SCHEMA_VERSION = 3;

/**
 * Initialize connection settings and migrate the catches / aquarium schema.
 * Mount via SQLiteProvider `onInit`.
 */
export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version === null) {
    throw new Error('Could not read the database schema version');
  }
  if (version.user_version > SCHEMA_VERSION) {
    throw new Error('Database schema is newer than this app supports');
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
    if (version.user_version < 2) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS aquarium_residents (
          id TEXT PRIMARY KEY NOT NULL,
          catch_id TEXT NOT NULL UNIQUE,
          species TEXT NOT NULL,
          sample_id TEXT NOT NULL,
          resolution TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (catch_id) REFERENCES catches(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_aquarium_residents_created_at
          ON aquarium_residents (created_at DESC);
      `);
    }
    if (version.user_version < 3) {
      // On-demand atlases: persist local file URIs (not Metro-bundled samples).
      await db.execAsync(`
        ALTER TABLE aquarium_residents ADD COLUMN atlas_png_uri TEXT NOT NULL DEFAULT '';
        ALTER TABLE aquarium_residents ADD COLUMN atlas_json_uri TEXT NOT NULL DEFAULT '';
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
