type Listener = () => void;

const listeners = new Set<Listener>();

/** Notify aquarium screens that residents changed. */
export function notifyAquariumChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeAquariumChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
