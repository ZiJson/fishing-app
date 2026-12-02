import { initializeDatabase } from '@/data/db';
import { SQLiteProvider } from 'expo-sqlite';
import type { PropsWithChildren } from 'react';

export function DatabaseProvider({ children }: PropsWithChildren) {
  return (
    <SQLiteProvider databaseName="fishing.db" onInit={initializeDatabase}>
      {children}
    </SQLiteProvider>
  );
}
