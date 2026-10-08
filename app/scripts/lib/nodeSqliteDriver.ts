/** Driver SQL para pruebas en Node (`node:sqlite`), con la misma interfaz que el de la app (expo-sqlite). */
import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlValue } from '../../src/data/local/driver';

export function openNodeDriver(file = ':memory:'): SqlDriver {
  const db = new DatabaseSync(file);
  let inTx = false;
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, params: SqlValue[] = []) => ({
      changes: Number(db.prepare(sql).run(...params).changes),
    }),
    all: <T>(sql: string, params: SqlValue[] = []) => db.prepare(sql).all(...params) as T[],
    get: <T>(sql: string, params: SqlValue[] = []) =>
      db.prepare(sql).get(...params) as T | undefined,
    transaction: <T>(fn: () => T): T => {
      if (inTx) throw new Error('Las transacciones no se anidan');
      inTx = true;
      db.exec('begin');
      try {
        const result = fn();
        db.exec('commit');
        return result;
      } catch (e) {
        db.exec('rollback');
        throw e;
      } finally {
        inTx = false;
      }
    },
    close: () => db.close(),
  };
}
