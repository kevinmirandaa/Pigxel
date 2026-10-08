/**
 * Esquema SQLite local (una base de datos por usuario). Migraciones numeradas con `PRAGMA user_version`.
 * Espejo del esquema de Supabase: mismos nombres de columna (snake_case), ids de cliente, fechas ISO (texto),
 * `updated_at` y `deleted_at` (borrado lógico) en todas las tablas de datos, y una bandeja de salida (`outbox`)
 * con las filas pendientes de subir.
 */
import type { SqlDriver } from './driver';

export const MIGRATIONS: readonly string[] = [
  `
  create table meta (key text primary key, value text);

  create table profile (
    id text primary key,
    full_name text not null default '',
    username text not null default '',
    email text not null default '',
    phone text,
    updated_at text not null
  );

  create table settings (
    id integer primary key check (id = 1),
    currency text not null default 'CRC',
    language text not null default 'es',
    appearance text not null default 'system',
    limit_enabled integer not null default 0,
    limit_amount integer not null default 0,
    limit_period text not null default 'monthly',
    notify_subscriptions integer not null default 1,
    notify_goals integer not null default 1,
    notify_email integer not null default 1,
    updated_at text not null
  );

  create table accounts (
    id text primary key,
    name text not null,
    description text,
    icon text not null,
    initial_amount integer not null default 0,
    created_at text not null,
    updated_at text not null,
    deleted_at text
  );

  create table categories (
    id text primary key,
    name text not null,
    icon text not null,
    created_at text not null,
    updated_at text not null,
    deleted_at text
  );
  create unique index categories_name_uq on categories (lower(name)) where deleted_at is null;

  create table transactions (
    id text primary key,
    account_id text not null,
    category_id text,
    type text not null check (type in ('income','expense')),
    title text not null default '',
    amount integer not null check (amount > 0),
    icon text,
    occurred_at text not null,
    created_at text not null,
    updated_at text not null,
    deleted_at text
  );
  create index transactions_account_idx on transactions (account_id);
  create index transactions_category_idx on transactions (category_id);
  create index transactions_date_idx on transactions (occurred_at);

  create table subscriptions (
    id text primary key,
    name text not null,
    icon text not null,
    cost integer not null default 0,
    status text not null default 'active',
    plan text not null default 'monthly',
    next_charge_at text not null,
    created_at text not null,
    updated_at text not null,
    deleted_at text
  );

  create table goals (
    id text primary key,
    name text not null,
    icon text not null,
    target_amount integer not null,
    current_amount integer not null default 0,
    created_at text not null,
    updated_at text not null,
    deleted_at text
  );

  -- Filas pendientes de subir (una entrada por fila; al subir se lee su estado ACTUAL, borrado lógico incluido).
  create table outbox (
    tbl text not null,
    row_id text not null,
    queued_at text not null,
    attempts integer not null default 0,
    last_error text,
    dead integer not null default 0,
    primary key (tbl, row_id)
  );

  -- Última marca de descarga por tabla.
  create table sync_state (tbl text primary key, cursor text);
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Aplica las migraciones que falten. Idempotente. */
export function migrate(db: SqlDriver): void {
  const current = db.get<{ user_version: number }>('pragma user_version')?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v += 1) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v] as string);
      db.exec(`pragma user_version = ${v + 1}`);
    });
  }
}

/** Categorías que recibe todo usuario nuevo (las mismas que crea el trigger `handle_new_user`). */
export const DEFAULT_CATEGORIES: readonly { name: string; icon: string }[] = [
  { name: 'Alimentación', icon: '☕' },
  { name: 'Transporte', icon: '🚗' },
  { name: 'Entretenimiento', icon: '🎬' },
  { name: 'Compras', icon: '🛒' },
  { name: 'Salud', icon: '🩺' },
  { name: 'Educación', icon: '🎓' },
  { name: 'Hogar', icon: '🏠' },
  { name: 'Otros', icon: '📦' },
];
