/**
 * Holds the in-progress photo URI between the capture screen and review.
 * Avoids stuffing long file:// URIs into route params.
 */
let pendingPhotoUri: string | null = null;

export function setPendingPhotoUri(uri: string): void {
  pendingPhotoUri = uri;
}

export function getPendingPhotoUri(): string | null {
  return pendingPhotoUri;
}

export function clearPendingPhotoUri(): void {
  pendingPhotoUri = null;
}
