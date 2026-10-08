/** Driver SQL mínimo y SÍNCRONO (expo-sqlite en la app, `node:sqlite` en las pruebas). Sin React Native. */
export type SqlValue = string | number | null;

export interface SqlDriver {
  exec(sql: string): void;
  run(sql: string, params?: SqlValue[]): { changes: number };
  all<T>(sql: string, params?: SqlValue[]): T[];
  get<T>(sql: string, params?: SqlValue[]): T | undefined;
  /** Ejecuta `fn` de forma atómica: todo o nada. No se anidan. */
  transaction<T>(fn: () => T): T;
  close(): void;
}
