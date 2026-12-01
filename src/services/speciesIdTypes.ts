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
  /** HTTP status returned by xAI, when applicable. */
  upstreamStatus?: number;
  /** xAI `code` field (often a string like `invalid_image`). */
  upstreamCode?: string;
  /** Raw xAI `error` string/body for debugging. */
  upstreamError?: string;
};
