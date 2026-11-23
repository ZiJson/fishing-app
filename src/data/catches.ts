import type { SQLiteDatabase } from "expo-sqlite";

import type { CatchRecord, NewCatchInput } from "@/data/types";

type CatchRow = {
  id: string;
  photo_uri: string;
  species: string;
  notes: string | null;
  created_at: string;
};

function mapRow(row: CatchRow): CatchRecord {
  return {
    id: row.id,
    photoUri: row.photo_uri,
    species: row.species,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export async function listCatches(
  db: SQLiteDatabase,
): Promise<CatchRecord[]> {
  const rows = await db.getAllAsync<CatchRow>(
    `SELECT id, photo_uri, species, notes, created_at
     FROM catches
     ORDER BY created_at DESC`,
  );
  return rows.map(mapRow);
}

export async function getCatchById(
  db: SQLiteDatabase,
  id: string,
): Promise<CatchRecord | null> {
  const row = await db.getFirstAsync<CatchRow>(
    `SELECT id, photo_uri, species, notes, created_at
     FROM catches
     WHERE id = ?`,
    id,
  );
  return row ? mapRow(row) : null;
}

export async function insertCatch(
  db: SQLiteDatabase,
  input: NewCatchInput,
): Promise<CatchRecord> {
  await db.runAsync(
    `INSERT INTO catches (id, photo_uri, species, notes, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    input.id,
    input.photoUri,
    input.species.trim(),
    input.notes?.trim() ? input.notes.trim() : null,
    input.createdAt,
  );

  const created = await getCatchById(db, input.id);
  if (!created) {
    throw new Error("Failed to read catch after insert");
  }
  return created;
}
