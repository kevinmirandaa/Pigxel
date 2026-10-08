/**
 * Motor de sincronización "local primero" (sin React Native, probado con un servidor falso).
 *  · SUBIR: cada fila de la bandeja de salida se sube con su estado actual (`upsert` por id, idempotente; el borrado
 *    lógico es un campo más). Un error de red detiene la subida sin perder nada; un error permanente aparta la fila.
 *  · BAJAR: por tabla, filas modificadas desde la última marca (`updated_at`); no pisan filas con cambios pendientes.
 *  · Conflictos: gana el último que llega al servidor (el servidor pone `updated_at`); el borrado lógico viaja igual.
 */
import type { SqlDriver, SqlValue } from '../driver';
import { nowIso } from '../ids';

export type Row = Record<string, unknown>;
export type DataTable = 'accounts' | 'categories' | 'transactions' | 'subscriptions' | 'goals';
export type SingleTable = 'profiles' | 'user_settings';
export type SyncTableName = DataTable | SingleTable;

/** Orden de dependencias: cuentas y categorías antes que movimientos. */
export const DATA_TABLES: readonly DataTable[] = [
  'accounts',
  'categories',
  'transactions',
  'subscriptions',
  'goals',
];
const PUSH_ORDER: readonly SyncTableName[] = [...DATA_TABLES, 'profiles', 'user_settings'];
export const PAGE_SIZE = 500;
const MAX_ATTEMPTS = 5;

export interface RemoteApi {
  /** ¿La migración de sincronización (updated_at/deleted_at) está aplicada en el servidor? */
  hasSyncColumns(): Promise<boolean>;
  upsertRow(table: DataTable, row: Row): Promise<void>;
  patchSingle(table: SingleTable, id: string, patch: Row): Promise<void>;
  fetchChanges(table: DataTable, cursor: string | null, limit: number): Promise<Row[]>;
  fetchSingle(table: SingleTable, id: string): Promise<Row | null>;
}

/** Error de red (sin conexión, tiempo agotado): reintentar más tarde, no es un fallo de los datos. */
export class NetworkSyncError extends Error {}

export interface SyncResult {
  status: 'ok' | 'offline' | 'no-backup' | 'error';
  pushed: number;
  pulled: number;
  dead: number;
  error?: string;
}

const iso = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown): number => Number(v ?? 0);

// ───────── Local → servidor ─────────
function toRemoteRow(table: DataTable, local: Row): Row {
  const base: Row = {
    id: local.id,
    created_at: local.created_at,
    deleted_at: local.deleted_at ?? null,
  };
  switch (table) {
    case 'accounts':
      return {
        ...base,
        name: local.name,
        description: local.description ?? null,
        icon: local.icon,
        initial_amount: local.initial_amount,
      };
    case 'categories':
      return { ...base, name: local.name, icon: local.icon };
    case 'transactions':
      return {
        ...base,
        account_id: local.account_id,
        category_id: local.category_id ?? null,
        type: local.type,
        title: local.title,
        amount: local.amount,
        icon: local.icon ?? null,
        occurred_at: local.occurred_at,
      };
    case 'subscriptions':
      return {
        ...base,
        name: local.name,
        icon: local.icon,
        cost: local.cost,
        status: local.status,
        plan: local.plan,
        next_charge_at: local.next_charge_at,
      };
    case 'goals':
      return {
        ...base,
        name: local.name,
        icon: local.icon,
        target_amount: local.target_amount,
        current_amount: local.current_amount,
      };
  }
}

function readLocal(db: SqlDriver, table: string, id: string): Row | undefined {
  return db.get<Row>(`select * from ${table} where id = ?`, [id]);
}

const LOCAL_NAME: Record<SyncTableName, string> = {
  accounts: 'accounts',
  categories: 'categories',
  transactions: 'transactions',
  subscriptions: 'subscriptions',
  goals: 'goals',
  profiles: 'profile',
  user_settings: 'settings',
};

export function pendingCount(db: SqlDriver): number {
  return db.get<{ n: number }>('select count(*) as n from outbox where dead = 0')?.n ?? 0;
}
export function deadCount(db: SqlDriver): number {
  return db.get<{ n: number }>('select count(*) as n from outbox where dead = 1')?.n ?? 0;
}

const isPermanent = (message: string): boolean =>
  /violates|constraint|row-level security|permission denied|invalid input|23\d{3}|42\d{3}/i.test(
    message,
  );

export async function pushPending(
  db: SqlDriver,
  remote: RemoteApi,
  userId: string,
): Promise<{ pushed: number; offline: boolean }> {
  const entries = db
    .all<{ tbl: SyncTableName; row_id: string; queued_at: string; attempts: number }>(
      'select tbl, row_id, queued_at, attempts from outbox where dead = 0',
    )
    .sort(
      (a, b) =>
        PUSH_ORDER.indexOf(a.tbl) - PUSH_ORDER.indexOf(b.tbl) ||
        a.queued_at.localeCompare(b.queued_at),
    );

  let pushed = 0;
  for (const entry of entries) {
    try {
      if (entry.tbl === 'profiles') {
        const p = db.get<Row>('select * from profile limit 1');
        if (p) {
          await remote.patchSingle('profiles', userId, {
            full_name: p.full_name,
            username: p.username,
            phone: p.phone ?? null,
          });
        }
      } else if (entry.tbl === 'user_settings') {
        const s = db.get<Row>('select * from settings where id = 1');
        if (s) {
          await remote.patchSingle('user_settings', userId, {
            currency: s.currency,
            language: s.language,
            appearance: s.appearance,
            limit_enabled: s.limit_enabled === 1,
            limit_amount: s.limit_amount,
            limit_period: s.limit_period,
            notify_subscriptions: s.notify_subscriptions === 1,
            notify_goals: s.notify_goals === 1,
            notify_email: s.notify_email === 1,
          });
        }
      } else {
        const local = readLocal(db, LOCAL_NAME[entry.tbl], entry.row_id);
        if (local) await remote.upsertRow(entry.tbl, toRemoteRow(entry.tbl, local));
      }
      // Solo se quita de la bandeja si nadie la modificó mientras subía.
      db.run('delete from outbox where tbl = ? and row_id = ? and queued_at = ?', [
        entry.tbl,
        entry.row_id,
        entry.queued_at,
      ]);
      pushed += 1;
    } catch (e) {
      if (e instanceof NetworkSyncError) return { pushed, offline: true };
      const message = e instanceof Error ? e.message : String(e);
      const attempts = entry.attempts + 1;
      const dead = isPermanent(message) || attempts >= MAX_ATTEMPTS ? 1 : 0;
      db.run(
        'update outbox set attempts = ?, last_error = ?, dead = ? where tbl = ? and row_id = ?',
        [attempts, message.slice(0, 300), dead, entry.tbl, entry.row_id],
      );
    }
  }
  return { pushed, offline: false };
}

// ───────── Servidor → local ─────────
const UPSERTS: Record<DataTable, { cols: string[]; map: (r: Row) => SqlValue[] }> = {
  accounts: {
    cols: [
      'id',
      'name',
      'description',
      'icon',
      'initial_amount',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    map: (r) => [
      str(r.id),
      str(r.name),
      r.description == null ? null : str(r.description),
      str(r.icon),
      num(r.initial_amount),
      iso(r.created_at) ?? nowIso(),
      iso(r.updated_at) ?? nowIso(),
      iso(r.deleted_at),
    ],
  },
  categories: {
    cols: ['id', 'name', 'icon', 'created_at', 'updated_at', 'deleted_at'],
    map: (r) => [
      str(r.id),
      str(r.name),
      str(r.icon),
      iso(r.created_at) ?? nowIso(),
      iso(r.updated_at) ?? nowIso(),
      iso(r.deleted_at),
    ],
  },
  transactions: {
    cols: [
      'id',
      'account_id',
      'category_id',
      'type',
      'title',
      'amount',
      'icon',
      'occurred_at',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    map: (r) => [
      str(r.id),
      str(r.account_id),
      r.category_id == null ? null : str(r.category_id),
      str(r.type),
      str(r.title),
      num(r.amount),
      r.icon == null ? null : str(r.icon),
      iso(r.occurred_at) ?? nowIso(),
      iso(r.created_at) ?? nowIso(),
      iso(r.updated_at) ?? nowIso(),
      iso(r.deleted_at),
    ],
  },
  subscriptions: {
    cols: [
      'id',
      'name',
      'icon',
      'cost',
      'status',
      'plan',
      'next_charge_at',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    map: (r) => [
      str(r.id),
      str(r.name),
      str(r.icon),
      num(r.cost),
      str(r.status),
      str(r.plan),
      str(r.next_charge_at).slice(0, 10),
      iso(r.created_at) ?? nowIso(),
      iso(r.updated_at) ?? nowIso(),
      iso(r.deleted_at),
    ],
  },
  goals: {
    cols: [
      'id',
      'name',
      'icon',
      'target_amount',
      'current_amount',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    map: (r) => [
      str(r.id),
      str(r.name),
      str(r.icon),
      num(r.target_amount),
      num(r.current_amount),
      iso(r.created_at) ?? nowIso(),
      iso(r.updated_at) ?? nowIso(),
      iso(r.deleted_at),
    ],
  },
};

function isDirty(db: SqlDriver, table: SyncTableName, id: string): boolean {
  return !!db.get('select 1 as x from outbox where tbl = ? and row_id = ?', [table, id]);
}

function applyRow(db: SqlDriver, table: DataTable, row: Row): void {
  const { cols, map } = UPSERTS[table];
  const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
  db.run(
    `insert into ${table} (${cols.join(', ')}) values (${cols.map(() => '?').join(', ')})
     on conflict(id) do update set ${updates.join(', ')}`,
    map(row),
  );
}

function applyProfile(db: SqlDriver, row: Row): void {
  db.run(
    `insert into profile (id, full_name, username, email, phone, updated_at) values (?, ?, ?, ?, ?, ?)
     on conflict(id) do update set full_name = excluded.full_name, username = excluded.username,
       email = excluded.email, phone = excluded.phone, updated_at = excluded.updated_at`,
    [
      str(row.id),
      str(row.full_name),
      str(row.username),
      str(row.email),
      row.phone == null ? null : str(row.phone),
      iso(row.updated_at) ?? nowIso(),
    ],
  );
}

function applySettings(db: SqlDriver, row: Row): void {
  db.run(
    `insert into settings (id, currency, language, appearance, limit_enabled, limit_amount, limit_period,
       notify_subscriptions, notify_goals, notify_email, updated_at)
     values (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(id) do update set currency = excluded.currency, language = excluded.language,
       appearance = excluded.appearance, limit_enabled = excluded.limit_enabled, limit_amount = excluded.limit_amount,
       limit_period = excluded.limit_period, notify_subscriptions = excluded.notify_subscriptions,
       notify_goals = excluded.notify_goals, notify_email = excluded.notify_email, updated_at = excluded.updated_at`,
    [
      row.currency === 'USD' ? 'USD' : 'CRC',
      str(row.language) || 'es',
      str(row.appearance) || 'system',
      row.limit_enabled ? 1 : 0,
      num(row.limit_amount),
      str(row.limit_period) || 'monthly',
      row.notify_subscriptions === false ? 0 : 1,
      row.notify_goals === false ? 0 : 1,
      row.notify_email === false ? 0 : 1,
      iso(row.updated_at) ?? nowIso(),
    ],
  );
}

export async function pullChanges(
  db: SqlDriver,
  remote: RemoteApi,
  userId: string,
  incremental: boolean,
): Promise<number> {
  let pulled = 0;
  for (const table of DATA_TABLES) {
    let cursor: string | null = incremental
      ? (db.get<{ cursor: string | null }>('select cursor from sync_state where tbl = ?', [table])
          ?.cursor ?? null)
      : null;
    for (;;) {
      const rows = await remote.fetchChanges(table, cursor, PAGE_SIZE);
      db.transaction(() => {
        for (const row of rows) {
          if (isDirty(db, table, str(row.id))) continue; // el cambio local pendiente tiene prioridad
          try {
            applyRow(db, table, row);
            pulled += 1;
          } catch {
            // Fila que choca con una local (p. ej. categoría con el mismo nombre): se omite; no detiene la descarga.
          }
        }
      });
      const last = rows[rows.length - 1];
      const next = last?.updated_at ? String(last.updated_at) : null;
      if (next && incremental) {
        db.run('insert or replace into sync_state (tbl, cursor) values (?, ?)', [table, next]);
      }
      if (rows.length < PAGE_SIZE || !next || next === cursor) break;
      cursor = next;
    }
  }
  const profile = await remote.fetchSingle('profiles', userId);
  if (profile && !isDirty(db, 'profiles', userId)) db.transaction(() => applyProfile(db, profile));
  const settings = await remote.fetchSingle('user_settings', userId);
  if (settings && !isDirty(db, 'user_settings', userId))
    db.transaction(() => applySettings(db, settings));
  return pulled;
}

export const isInitialized = (db: SqlDriver): boolean =>
  db.get<{ value: string }>("select value from meta where key = 'initialized'")?.value === '1';

export function setMeta(db: SqlDriver, key: string, value: string): void {
  db.run('insert or replace into meta (key, value) values (?, ?)', [key, value]);
}
export const getMeta = (db: SqlDriver, key: string): string | null =>
  db.get<{ value: string }>('select value from meta where key = ?', [key])?.value ?? null;

/** Una sincronización completa: subir y bajar. Nunca lanza: devuelve el resultado. */
export async function runSync(
  db: SqlDriver,
  remote: RemoteApi,
  userId: string,
): Promise<SyncResult> {
  const result: SyncResult = { status: 'ok', pushed: 0, pulled: 0, dead: 0 };
  try {
    const hasCols = await remote.hasSyncColumns();
    const initialized = isInitialized(db);
    if (!hasCols) {
      // Sin la migración no se puede respaldar ni sincronizar: solo se importa lo que ya existía (una vez).
      if (!initialized) {
        result.pulled = await pullChanges(db, remote, userId, false);
        setMeta(db, 'initialized', '1');
      }
      result.status = 'no-backup';
      result.dead = deadCount(db);
      return result;
    }
    const push = await pushPending(db, remote, userId);
    result.pushed = push.pushed;
    if (push.offline) {
      result.status = 'offline';
      return result;
    }
    result.pulled = await pullChanges(db, remote, userId, true);
    if (!initialized) setMeta(db, 'initialized', '1');
    setMeta(db, 'last_sync_at', nowIso());
    result.dead = deadCount(db);
    return result;
  } catch (e) {
    if (e instanceof NetworkSyncError) {
      result.status = 'offline';
      return result;
    }
    result.status = 'error';
    result.error = e instanceof Error ? e.message : String(e);
    return result;
  }
}
