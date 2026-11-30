type Listener = () => void;

const listeners = new Set<Listener>();

/** Notify encyclopedia (and others) that catches changed. */
export function notifyCatchesChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeCatchesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
