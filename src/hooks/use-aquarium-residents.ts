import { listAquariumResidents } from '@/data/aquarium';
import { subscribeAquariumChanged } from '@/data/aquarium-events';
import type { AquariumResident } from '@/data/types';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

type AquariumResidentsState = {
  residents: AquariumResident[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useAquariumResidents(): AquariumResidentsState {
  const db = useSQLiteContext();
  const [residents, setResidents] = useState<AquariumResident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const rows = await listAquariumResidents(db);
      setResidents(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法載入魚缸');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      return subscribeAquariumChanged(() => {
        void refresh();
      });
    }, [refresh])
  );

  return { residents, loading, error, refresh };
}
