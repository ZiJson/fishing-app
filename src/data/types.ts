import type { FishAtlasResolutionId, FishAtlasSampleId } from '@/config/fish-atlas';

export type CatchRecord = {
  id: string;
  photoUri: string;
  species: string;
  notes: string | null;
  createdAt: string;
};

export type NewCatchInput = {
  id: string;
  photoUri: string;
  species: string;
  notes?: string | null;
  createdAt: string;
};

/** A catch that has been added to the product aquarium with a pixel atlas. */
export type AquariumResident = {
  id: string;
  catchId: string;
  species: string;
  sampleId: FishAtlasSampleId;
  resolution: FishAtlasResolutionId;
  createdAt: string;
};

export type NewAquariumResidentInput = {
  id: string;
  catchId: string;
  species: string;
  sampleId: FishAtlasSampleId;
  resolution: FishAtlasResolutionId;
  createdAt: string;
};
