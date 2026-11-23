import { listCatches } from "@/data/catches";
import { subscribeCatchesChanged } from "@/data/catch-events";
import type { CatchRecord } from "@/data/types";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";

type CatchesState = {
  catches: CatchRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useCatches(): CatchesState {
  const db = useSQLiteContext();
  const [catches, setCatches] = useState<CatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const rows = await listCatches(db);
      setCatches(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "無法載入圖鑑");
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      return subscribeCatchesChanged(() => {
        void refresh();
      });
    }, [refresh]),
  );

  return { catches, loading, error, refresh };
}
