import type { SQLiteDatabase } from 'expo-sqlite';

import type { AquariumResident, NewAquariumResidentInput } from '@/data/types';
import type { FishAtlasResolutionId, FishAtlasSampleId } from '@/config/fish-atlas';

type AquariumRow = {
  id: string;
  catch_id: string;
  species: string;
  sample_id: string;
  resolution: string;
  created_at: string;
};

function mapRow(row: AquariumRow): AquariumResident {
  return {
    id: row.id,
    catchId: row.catch_id,
    species: row.species,
    sampleId: row.sample_id as FishAtlasSampleId,
    resolution: row.resolution as FishAtlasResolutionId,
    createdAt: row.created_at,
  };
}

export async function listAquariumResidents(db: SQLiteDatabase): Promise<AquariumResident[]> {
  const rows = await db.getAllAsync<AquariumRow>(
    `SELECT id, catch_id, species, sample_id, resolution, created_at
     FROM aquarium_residents
     ORDER BY created_at DESC`
  );
  return rows.map(mapRow);
}

export async function getAquariumResidentByCatchId(
  db: SQLiteDatabase,
  catchId: string
): Promise<AquariumResident | null> {
  const row = await db.getFirstAsync<AquariumRow>(
    `SELECT id, catch_id, species, sample_id, resolution, created_at
     FROM aquarium_residents
     WHERE catch_id = ?`,
    catchId
  );
  return row ? mapRow(row) : null;
}

export async function insertAquariumResident(
  db: SQLiteDatabase,
  input: NewAquariumResidentInput
): Promise<AquariumResident> {
  await db.runAsync(
    `INSERT INTO aquarium_residents (id, catch_id, species, sample_id, resolution, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    input.id,
    input.catchId,
    input.species.trim(),
    input.sampleId,
    input.resolution,
    input.createdAt
  );

  const created = await getAquariumResidentByCatchId(db, input.catchId);
  if (!created) {
    throw new Error('Failed to read aquarium resident after insert');
  }
  return created;
}
