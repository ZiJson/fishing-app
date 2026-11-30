export type SpeciesSuggestion = {
  commonName: string;
  scientificName: string | null;
  confidenceNote: string | null;
  /** Prefill value for the species TextInput. */
  displayName: string;
};

export type IdentifySpeciesFailure = {
  code: "missing_api_key" | "unclear" | "api" | "parse" | "bad_request";
  message: string;
};
