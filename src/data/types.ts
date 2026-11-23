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
