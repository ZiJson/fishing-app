import type { FishAtlasResolutionId } from '@/config/fish-atlas';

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

/** A catch that has been added to the product aquarium with a generated atlas. */
export type AquariumResident = {
  id: string;
  catchId: string;
  species: string;
  sampleId: string;
  resolution: FishAtlasResolutionId;
  /** Document-directory file URI for generated fish.png */
  atlasPngUri: string;
  /** Document-directory file URI for generated fish.json */
  atlasJsonUri: string;
  createdAt: string;
};

export type NewAquariumResidentInput = {
  id: string;
  catchId: string;
  species: string;
  sampleId: string;
  resolution: FishAtlasResolutionId;
  atlasPngUri: string;
  atlasJsonUri: string;
  createdAt: string;
};
