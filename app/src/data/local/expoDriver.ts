/** Driver de SQLite para la app (expo-sqlite, API síncrona). Solo React Native / Expo Go. */
import * as SQLite from 'expo-sqlite';

import type { SqlDriver, SqlValue } from './driver';

export function openExpoDriver(file: string): SqlDriver {
  const db = SQLite.openDatabaseSync(file);
  db.execSync('pragma journal_mode = wal');
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, params: SqlValue[] = []) => ({ changes: db.runSync(sql, params).changes }),
    all: <T>(sql: string, params: SqlValue[] = []) => db.getAllSync(sql, params) as T[],
    get: <T>(sql: string, params: SqlValue[] = []) =>
      (db.getFirstSync(sql, params) as T | null) ?? undefined,
    transaction: <T>(fn: () => T): T => {
      let result!: T;
      db.withTransactionSync(() => {
        result = fn();
      });
      return result;
    },
    close: () => db.closeSync(),
  };
}

export function deleteExpoDatabase(file: string): void {
  try {
    SQLite.deleteDatabaseSync(file);
  } catch {
    // ya no existe
  }
}
