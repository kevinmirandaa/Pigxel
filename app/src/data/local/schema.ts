/**
 * Esquemas SQLite. Todo vive en el teléfono: una base de identidad (usuarios y sesión) y una base de datos
 * financiera por usuario. Migraciones numeradas con `PRAGMA user_version`; montos enteros y fechas ISO (texto).
 */
import type { SqlDriver } from './driver';

/** Datos financieros de UN usuario. Las claves foráneas hacen la cascada de borrado. */
export const DATA_MIGRATIONS: readonly string[] = [
  `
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
    limit_amount integer not null default 0 check (limit_amount >= 0),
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
    initial_amount integer not null default 0 check (initial_amount >= 0),
    created_at text not null
  );

  create table categories (
    id text primary key,
    name text not null,
    icon text not null,
    created_at text not null
  );
  create unique index categories_name_uq on categories (lower(name));

  create table transactions (
    id text primary key,
    account_id text not null references accounts (id) on delete cascade,
    category_id text references categories (id) on delete set null,
    type text not null check (type in ('income','expense')),
    title text not null default '',
    amount integer not null check (amount > 0),
    icon text,
    occurred_at text not null,
    created_at text not null
  );
  create index transactions_account_idx on transactions (account_id);
  create index transactions_category_idx on transactions (category_id);
  create index transactions_date_idx on transactions (occurred_at);

  create table subscriptions (
    id text primary key,
    name text not null,
    icon text not null,
    cost integer not null default 0 check (cost >= 0),
    status text not null default 'active',
    plan text not null default 'monthly',
    next_charge_at text not null,
    created_at text not null
  );

  create table goals (
    id text primary key,
    name text not null,
    icon text not null,
    target_amount integer not null check (target_amount > 0),
    current_amount integer not null default 0 check (current_amount >= 0),
    created_at text not null
  );
  `,
];

/** Identidad: usuarios de ESTE teléfono y cuál tiene la sesión abierta. La contraseña solo se guarda como hash. */
export const AUTH_MIGRATIONS: readonly string[] = [
  `
  create table users (
    id text primary key,
    email text not null unique,
    name text not null,
    salt text not null,
    password_hash text not null,
    created_at text not null
  );
  create table session (
    id integer primary key check (id = 1),
    user_id text not null references users (id) on delete cascade
  );
  `,
];

export const SCHEMA_VERSION = DATA_MIGRATIONS.length;

/** Activa las claves foráneas y aplica las migraciones que falten. Idempotente. */
export function migrate(db: SqlDriver, migrations: readonly string[] = DATA_MIGRATIONS): void {
  db.exec('pragma foreign_keys = on');
  const current = db.get<{ user_version: number }>('pragma user_version')?.user_version ?? 0;
  for (let v = current; v < migrations.length; v += 1) {
    db.transaction(() => {
      db.exec(migrations[v] as string);
      db.exec(`pragma user_version = ${v + 1}`);
    });
  }
}
