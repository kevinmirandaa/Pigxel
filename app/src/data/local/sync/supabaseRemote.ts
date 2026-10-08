/** Implementación de `RemoteApi` sobre el cliente de Supabase (sin React Native: usable en pruebas). */
import type { PigxelClient } from '../../supabase/types';
import {
  DATA_TABLES,
  NetworkSyncError,
  type DataTable,
  type RemoteApi,
  type Row,
  type SingleTable,
} from './engine';

type PgError = { message?: string; code?: string; name?: string; status?: number } | null;

function fail(error: PgError): never {
  const message = error?.message ?? 'Error desconocido';
  if (
    error?.name === 'AuthRetryableFetchError' ||
    /network request failed|fetch failed|failed to fetch|network error|timed out|timeout/i.test(
      message,
    )
  ) {
    throw new NetworkSyncError(message);
  }
  throw new Error(`${error?.code ?? ''} ${message}`.trim());
}

export function createSupabaseRemote(client: PigxelClient): RemoteApi {
  // `any`: las tablas son dinámicas (el motor es genérico); la forma de las filas la fija el motor.
  const db = client as unknown as { from: (t: string) => any };
  let hasCols: boolean | null = null;

  async function guard<T>(run: () => PromiseLike<{ data: T; error: PgError }>): Promise<T> {
    let res: { data: T; error: PgError };
    try {
      res = await run();
    } catch (e) {
      throw new NetworkSyncError(e instanceof Error ? e.message : String(e));
    }
    if (res.error) fail(res.error);
    return res.data;
  }

  return {
    async hasSyncColumns() {
      if (hasCols) return true;
      const probe = await db.from('accounts').select('id, updated_at, deleted_at').limit(1);
      if (probe.error) {
        const message = String(probe.error.message ?? '');
        if (
          /updated_at|deleted_at|column|does not exist/i.test(message) ||
          probe.error.code === '42703'
        ) {
          hasCols = false;
          return false;
        }
        fail(probe.error);
      }
      hasCols = true;
      return true;
    },

    async upsertRow(table: DataTable, row: Row) {
      const attempt = (r: Row) => guard(() => db.from(table).upsert(r, { onConflict: 'id' }));
      try {
        await attempt(row);
      } catch (e) {
        // La columna `icon` de movimientos llega con una migración: si falta, se sube sin el emoji propio.
        if (
          table === 'transactions' &&
          'icon' in row &&
          /icon/i.test(String((e as Error).message))
        ) {
          const { icon: _icon, ...rest } = row;
          await attempt(rest);
        } else throw e;
      }
    },

    async patchSingle(table: SingleTable, id: string, patch: Row) {
      const key = table === 'profiles' ? 'id' : 'user_id';
      await guard(() => db.from(table).update(patch).eq(key, id));
    },

    async fetchChanges(table: DataTable, cursor: string | null, limit: number) {
      const cols = await this.hasSyncColumns();
      let query = db.from(table).select('*');
      if (cols) {
        if (cursor) query = query.gte('updated_at', cursor);
        query = query.order('updated_at', { ascending: true }).order('id', { ascending: true });
      } else {
        query = query.order('created_at', { ascending: true }).order('id', { ascending: true });
      }
      // Sin la migración se baja todo (importación única) paginando por posición.
      const rows: Row[] = [];
      if (cols) {
        const page = (await guard(() => query.limit(limit))) as Row[];
        return page ?? [];
      }
      for (let from = 0; ; from += 1000) {
        const page = (await guard(() => query.range(from, from + 999))) as Row[];
        rows.push(...(page ?? []));
        if (!page || page.length < 1000) break;
      }
      return rows;
    },

    async fetchSingle(table: SingleTable, id: string) {
      const key = table === 'profiles' ? 'id' : 'user_id';
      const data = (await guard(() =>
        db.from(table).select('*').eq(key, id).maybeSingle(),
      )) as Row | null;
      return data ?? null;
    },
  };
}

export { DATA_TABLES };
