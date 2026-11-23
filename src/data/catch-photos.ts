import { Directory, File, Paths } from "expo-file-system";

const CATCH_DIR_NAME = "catches";

function getCatchDirectory(): Directory {
  return new Directory(Paths.document, CATCH_DIR_NAME);
}

/** Ensure the persistent catches photo directory exists. */
export function ensureCatchPhotoDirectory(): Directory {
  const dir = getCatchDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function extensionFromUri(uri: string): string {
  const bare = uri.split("?")[0] ?? uri;
  const match = bare.match(/\.([a-zA-Z0-9]+)$/);
  if (match?.[1]) {
    return match[1].toLowerCase();
  }
  return "jpg";
}

/**
 * Copy a temporary camera/library URI into the app document directory.
 * Returns the durable file URI to store in SQLite.
 */
export async function persistCatchPhoto(
  sourceUri: string,
  catchId: string,
): Promise<string> {
  const dir = ensureCatchPhotoDirectory();
  const ext = extensionFromUri(sourceUri);
  const destination = new File(dir, `${catchId}.${ext}`);

  if (destination.exists) {
    destination.delete();
  }

  const source = new File(sourceUri);
  await source.copy(destination);
  return destination.uri;
}

/** Best-effort delete of a persisted catch photo. */
export function deleteCatchPhoto(photoUri: string): void {
  try {
    const file = new File(photoUri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore missing/unreadable files during cleanup.
  }
}
