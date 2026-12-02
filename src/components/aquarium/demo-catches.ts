import type { CatchRecord } from "@/data/types";

/**
 * In-memory demo residents for local/dev preview when the tank is empty.
 * Not written to SQLite — real catches always take priority.
 */
export const DEMO_AQUARIUM_CATCHES: CatchRecord[] = [
  {
    id: "demo-catch-1",
    photoUri:
      "https://images.unsplash.com/photo-1524704654690-b56c05c78a00?w=240&h=240&fit=crop",
    species: "示範：小丑魚",
    notes: "僅預覽用",
    createdAt: "2026-03-01T10:00:00.000Z",
  },
  {
    id: "demo-catch-2",
    photoUri:
      "https://images.unsplash.com/photo-1524704796725-9fc3044a58b2?w=240&h=240&fit=crop",
    species: "示範：孔雀魚",
    notes: null,
    createdAt: "2026-03-02T11:00:00.000Z",
  },
  {
    id: "demo-catch-3",
    photoUri:
      "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=240&h=240&fit=crop",
    species: "示範：海水魚",
    notes: null,
    createdAt: "2026-03-03T12:00:00.000Z",
  },
  {
    id: "demo-catch-4",
    photoUri:
      "https://images.unsplash.com/photo-1535591273668-578e31182c4f?w=240&h=240&fit=crop",
    species: "示範：熱帶魚",
    notes: null,
    createdAt: "2026-03-04T13:00:00.000Z",
  },
];
