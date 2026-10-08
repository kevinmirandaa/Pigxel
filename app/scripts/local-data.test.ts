/// <reference types="node" />
/**
 * Pruebas de los datos locales y de la sincronización (sin red ni React Native): npm run test:local
 * Usa SQLite real en memoria (`node:sqlite`) y un servidor falso con las mismas reglas que Supabase
 * (updated_at que pone el servidor, claves foráneas, categorías únicas, borrado lógico).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createLocalContext, ensureDefaults } from '../src/data/local/context';
import type { SqlDriver } from '../src/data/local/driver';
import { createLocalRepositories, type LocalRepos } from '../src/data/local/repositories';
import { migrate, SCHEMA_VERSION } from '../src/data/local/schema';
import {
  NetworkSyncError,
  deadCount,
  isInitialized,
  pendingCount,
  runSync,
  type DataTable,
  type RemoteApi,
  type Row,
  type SingleTable,
} from '../src/data/local/sync/engine';
import {
  buildBackup,
  parseBackup,
  restoreBackup,
  serializeBackup,
} from '../src/features/backup/backup';
import { openNodeDriver } from './lib/nodeSqliteDriver';

// ───────── Servidor falso ─────────
class FakeServer {
  tables: Record<DataTable, Row[]> = {
    accounts: [],
    categories: [],
    transactions: [],
    subscriptions: [],
    goals: [],
  };
  profile: Row | null = null;
  settings: Row | null = null;
  online = true;
  hasCols = true;
  failWith: string | null = null;
  clock = 1_700_000_000_000;
  upserts = 0;
  private stamp = () => new Date((this.clock += 1000)).toISOString().replace('Z', '+00:00');

  api(): RemoteApi {
    const guard = () => {
      if (!this.online) throw new NetworkSyncError('Network request failed');
    };
    return {
      hasSyncColumns: async () => {
        guard();
        return this.hasCols;
      },
      upsertRow: async (table, row) => {
        guard();
        if (this.failWith) throw new Error(this.failWith);
        if (
          table === 'transactions' &&
          !this.tables.accounts.some((a) => a.id === row.account_id)
        ) {
          throw new Error('23503 violates foreign key constraint');
        }
        if (table === 'categories') {
          const clash = this.tables.categories.find(
            (c) =>
              c.id !== row.id &&
              !c.deleted_at &&
              !row.deleted_at &&
              String(c.name).toLowerCase() === String(row.name).toLowerCase(),
          );
          if (clash) throw new Error('23505 duplicate key value violates unique constraint');
        }
        this.upserts += 1;
        const list = this.tables[table];
        const i = list.findIndex((r) => r.id === row.id);
        const next = { ...(i >= 0 ? list[i] : {}), ...row, updated_at: this.stamp() };
        if (i >= 0) list[i] = next;
        else list.push(next);
      },
      patchSingle: async (table: SingleTable, id: string, patch: Row) => {
        guard();
        if (table === 'profiles')
          this.profile = { ...(this.profile ?? { id }), ...patch, updated_at: this.stamp() };
        else
          this.settings = {
            ...(this.settings ?? { user_id: id }),
            ...patch,
            updated_at: this.stamp(),
          };
      },
      fetchChanges: async (table, cursor, limit) => {
        guard();
        const rows = this.tables[table]
          .filter((r) => !cursor || String(r.updated_at) >= cursor)
          .sort(
            (a, b) =>
              String(a.updated_at).localeCompare(String(b.updated_at)) ||
              String(a.id).localeCompare(String(b.id)),
          );
        return (
          this.hasCols
            ? rows.slice(0, limit)
            : this.tables[table].map(({ updated_at: _u, deleted_at: _d, ...r }) => r)
        ).map((r) => ({ ...r }));
      },
      fetchSingle: async (table: SingleTable) => {
        guard();
        return table === 'profiles' ? this.profile : this.settings;
      },
    };
  }

  /** Datos que el servidor tiene para un usuario nuevo (los crea el trigger `handle_new_user`). */
  seedNewUser(userId: string, email: string) {
    this.profile = {
      id: userId,
      full_name: 'Kevin',
      username: 'kevin',
      email,
      phone: null,
      updated_at: this.stamp(),
    };
    this.settings = {
      user_id: userId,
      currency: 'CRC',
      language: 'es',
      appearance: 'system',
      limit_enabled: false,
      limit_amount: 0,
      limit_period: 'monthly',
      notify_subscriptions: true,
      notify_goals: true,
      notify_email: true,
      updated_at: this.stamp(),
    };
    const names = ['Alimentación', 'Transporte', 'Compras', 'Salud'];
    names.forEach((name, i) =>
      this.tables.categories.push({
        id: `srv-cat-${i}`,
        name,
        icon: '🛒',
        created_at: this.stamp(),
        updated_at: this.stamp(),
        deleted_at: null,
      }),
    );
  }
}

const USER = { userId: 'user-1', email: 'kevin@example.com' };

/** Un "teléfono": base SQLite en memoria + repositorios + contexto. */
function phone(server?: FakeServer) {
  const dbs = new Map<string, SqlDriver>();
  const ctx = createLocalContext({
    openDb: (id) => {
      const db = openNodeDriver();
      dbs.set(id, db);
      return db;
    },
    deleteDbFile: () => undefined,
    changeEmail: async () => undefined,
    deleteRemoteAccount: async () => undefined,
  });
  ctx.activate(USER);
  const active = ctx.getActive()!;
  return {
    ctx,
    db: active.db,
    repos: active.repos,
    sync: async () => {
      const result = await runSync(active.db, server!.api(), USER.userId);
      if (isInitialized(active.db)) ensureDefaults(active.db, USER);
      return result;
    },
  };
}

async function basics(repos: LocalRepos) {
  const acc = await repos.accounts.create({ name: 'BCR', icon: '🏦', initialAmount: 10_000 });
  const cat = await repos.categories.create({ name: 'Mascotas', icon: '🐶' });
  return { acc, cat };
}

describe('base local · esquema', () => {
  it('migra a la versión actual y es idempotente', () => {
    const db = openNodeDriver();
    migrate(db);
    migrate(db);
    assert.equal(
      db.get<{ user_version: number }>('pragma user_version')?.user_version,
      SCHEMA_VERSION,
    );
    for (const t of [
      'accounts',
      'categories',
      'transactions',
      'subscriptions',
      'goals',
      'profile',
      'settings',
      'outbox',
    ]) {
      assert.ok(db.get(`select name from sqlite_master where name = ?`, [t]), t);
    }
  });
});

describe('repositorios locales · cuentas y saldos', () => {
  it('crea, lista en orden y calcula el saldo (inicial + ingresos − gastos)', async () => {
    const { repos } = phone();
    const { acc } = await basics(repos);
    await repos.transactions.create({
      type: 'expense',
      amount: 2_500,
      title: 'Café',
      accountId: acc.id,
      categoryId: null,
    });
    await repos.transactions.create({
      type: 'income',
      amount: 1_000,
      title: 'Pago',
      accountId: acc.id,
      categoryId: null,
    });
    const list = await repos.accounts.list();
    assert.equal(list.length, 1);
    assert.equal(list[0]!.balance, 8_500);
    assert.equal(await repos.accounts.getTotalBalance(), 8_500);
  });
  it('valida con los mismos mensajes', async () => {
    const { repos } = phone();
    await assert.rejects(
      repos.accounts.create({ name: '  ', icon: '🏦', initialAmount: 0 }),
      /Ingresa un nombre/,
    );
    await assert.rejects(
      repos.accounts.create({ name: 'x', icon: 'no', initialAmount: 0 }),
      /un solo emoji/,
    );
    await assert.rejects(
      repos.accounts.create({ name: 'x', icon: '🏦', initialAmount: -1 }),
      /entero de 0 o más/,
    );
    await assert.rejects(
      repos.accounts.create({ name: 'x', icon: '🏦', initialAmount: 1.5 }),
      /entero de 0 o más/,
    );
    await assert.rejects(
      repos.accounts.create({
        name: 'x',
        icon: '🏦',
        initialAmount: 0,
        description: 'y'.repeat(121),
      }),
      /demasiado larga/,
    );
  });
  it('borrar una cuenta borra sus movimientos y cambia el saldo total', async () => {
    const { repos } = phone();
    const { acc } = await basics(repos);
    const other = await repos.accounts.create({
      name: 'Efectivo',
      icon: '💵',
      initialAmount: 5_000,
    });
    await repos.transactions.create({
      type: 'expense',
      amount: 100,
      title: 'a',
      accountId: acc.id,
      categoryId: null,
    });
    await repos.transactions.create({
      type: 'expense',
      amount: 200,
      title: 'b',
      accountId: other.id,
      categoryId: null,
    });
    assert.equal(await repos.accounts.countTransactions(acc.id), 1);
    await repos.accounts.delete(acc.id);
    assert.equal((await repos.accounts.list()).length, 1);
    assert.equal((await repos.transactions.list()).length, 1);
    assert.equal(await repos.accounts.getTotalBalance(), 4_800);
    await assert.rejects(repos.accounts.delete(acc.id), /No encontramos ese elemento/);
  });
});

describe('repositorios locales · categorías', () => {
  it('no permite duplicados (sin importar mayúsculas) y ordena en español', async () => {
    const { repos } = phone();
    await repos.categories.create({ name: 'Zeta', icon: '🅰️' });
    await repos.categories.create({ name: 'Ángel', icon: '👼' });
    await assert.rejects(
      repos.categories.create({ name: 'zeta', icon: '🅰️' }),
      /Ya tienes una categoría con ese nombre/,
    );
    assert.deepEqual(
      (await repos.categories.list()).map((c) => c.name),
      ['Ángel', 'Zeta'],
    );
  });
  it('borrar una categoría conserva sus movimientos como "Sin categoría" y libera el nombre', async () => {
    const { repos } = phone();
    const { acc, cat } = await basics(repos);
    await repos.transactions.create({
      type: 'expense',
      amount: 300,
      title: 'Croquetas',
      accountId: acc.id,
      categoryId: cat.id,
    });
    assert.equal(await repos.categories.countTransactions(cat.id), 1);
    await repos.categories.delete(cat.id);
    const [t] = await repos.transactions.list();
    assert.equal(t!.categoryId, null);
    assert.equal(t!.categoryLabel, 'Sin categoría');
    await repos.categories.create({ name: 'Mascotas', icon: '🐱' }); // el nombre quedó libre
  });
});

describe('repositorios locales · movimientos', () => {
  it('lista (más reciente primero), filtra por tipo, busca sin acentos y limita', async () => {
    const { repos } = phone();
    const { acc, cat } = await basics(repos);
    await repos.transactions.create({
      type: 'expense',
      amount: 100,
      title: 'Café',
      accountId: acc.id,
      categoryId: cat.id,
    });
    await new Promise((r) => setTimeout(r, 5));
    await repos.transactions.create({
      type: 'income',
      amount: 900,
      title: 'Sueldo',
      accountId: acc.id,
      categoryId: null,
    });
    const all = await repos.transactions.list();
    assert.equal(all[0]!.title, 'Sueldo');
    assert.equal((await repos.transactions.list({ type: 'expense' })).length, 1);
    assert.equal((await repos.transactions.list({ search: 'cafe' })).length, 1);
    assert.equal((await repos.transactions.list({ search: 'MASCOTAS' })).length, 1);
    assert.equal((await repos.transactions.list({ limit: 1 })).length, 1);
  });
  it('emoji: el propio > el de la categoría > el predeterminado', async () => {
    const { repos } = phone();
    const { acc, cat } = await basics(repos);
    const own = await repos.transactions.create({
      type: 'expense',
      amount: 1,
      title: 'a',
      accountId: acc.id,
      categoryId: cat.id,
      icon: '🍕',
    });
    const fromCat = await repos.transactions.create({
      type: 'expense',
      amount: 1,
      title: 'b',
      accountId: acc.id,
      categoryId: cat.id,
    });
    const dflt = await repos.transactions.create({
      type: 'income',
      amount: 1,
      title: 'c',
      accountId: acc.id,
      categoryId: null,
    });
    assert.equal(own.icon, '🍕');
    assert.equal(fromCat.icon, '🐶');
    assert.equal(dflt.icon, '💰');
  });
  it('valida monto, cuenta y categoría; borrar un movimiento devuelve el saldo', async () => {
    const { repos } = phone();
    const { acc } = await basics(repos);
    await assert.rejects(
      repos.transactions.create({
        type: 'expense',
        amount: 0,
        title: '',
        accountId: acc.id,
        categoryId: null,
      }),
      /mayor que 0/,
    );
    await assert.rejects(
      repos.transactions.create({
        type: 'expense',
        amount: 5,
        title: '',
        accountId: 'nope',
        categoryId: null,
      }),
      /no es válida/,
    );
    await assert.rejects(
      repos.transactions.create({
        type: 'expense',
        amount: 5,
        title: '',
        accountId: acc.id,
        categoryId: 'nope',
      }),
      /no es válida/,
    );
    const t = await repos.transactions.create({
      type: 'expense',
      amount: 4_000,
      title: 'x',
      accountId: acc.id,
      categoryId: null,
    });
    assert.equal((await repos.accounts.list())[0]!.balance, 6_000);
    await repos.transactions.delete(t.id);
    assert.equal((await repos.accounts.list())[0]!.balance, 10_000);
  });
  it('total y serie semanal suman lo mismo y solo cuentan esta semana', async () => {
    const { repos, db } = phone();
    const { acc } = await basics(repos);
    await repos.transactions.create({
      type: 'expense',
      amount: 700,
      title: 'hoy',
      accountId: acc.id,
      categoryId: null,
    });
    await repos.transactions.create({
      type: 'expense',
      amount: 300,
      title: 'hoy2',
      accountId: acc.id,
      categoryId: null,
    });
    db.run(
      `insert into transactions (id, account_id, type, title, amount, occurred_at, created_at, updated_at)
       values ('old', ?, 'expense', 'viejo', 999, '2020-01-01T10:00:00.000Z', '2020-01-01T10:00:00.000Z', '2020-01-01T10:00:00.000Z')`,
      [acc.id],
    );
    const total = await repos.transactions.getPeriodTotal('expense');
    const series = await repos.transactions.getWeeklySeries('expense');
    assert.equal(total, 1_000);
    assert.equal(
      series.reduce((s, p) => s + p.value, 0),
      1_000,
    );
    assert.equal(series.length, 7);
  });
});

describe('repositorios locales · suscripciones, objetivos y ajustes', () => {
  it('suscripciones: crear, pagar (avanza la fecha), costo mensual y borrar', async () => {
    const { repos } = phone();
    const s = await repos.subscriptions.create({
      name: 'Netflix',
      icon: '📺',
      cost: 6_000,
      status: 'active',
      plan: 'monthly',
      firstChargeAt: '2026-10-08',
    });
    await repos.subscriptions.create({
      name: 'Gym',
      icon: '🏋️',
      cost: 12_000,
      status: 'inactive',
      plan: 'yearly',
    });
    assert.equal(await repos.subscriptions.getMonthlyCost(), 6_000);
    const paid = await repos.subscriptions.markPaid(s.id);
    assert.ok(paid.nextChargeAt > s.nextChargeAt);
    await repos.subscriptions.delete(s.id);
    assert.equal((await repos.subscriptions.list()).length, 1);
    await assert.rejects(
      repos.subscriptions.create({
        name: 'x',
        icon: '📺',
        cost: 0,
        status: 'active',
        plan: 'monthly',
      }),
      /mayor que 0/,
    );
  });
  it('objetivos: crear, abonar con tope en la meta, borrar', async () => {
    const { repos } = phone();
    const g = await repos.goals.create({
      name: 'Viaje',
      icon: '✈️',
      targetAmount: 1_000,
      initialAmount: 100,
    });
    assert.equal(g.progressPercent, 10);
    const a = await repos.goals.contribute(g.id, 5_000);
    assert.equal(a.currentAmount, 1_000);
    assert.equal(a.progressPercent, 100);
    await assert.rejects(repos.goals.contribute(g.id, 0), /mayor que 0/);
    await assert.rejects(
      repos.goals.create({ name: 'x', icon: '✈️', targetAmount: 10, initialAmount: 11 }),
      /no puede superar/,
    );
    await repos.goals.delete(g.id);
    assert.equal((await repos.goals.list()).length, 0);
  });
  it('ajustes y perfil se guardan y se leen; el correo necesita la nube', async () => {
    const { repos, db } = phone();
    ensureDefaults(db, USER);
    const s = await repos.settings.updateSettings({
      currency: 'USD',
      spendingLimit: { enabled: true, amount: 10_000, period: 'monthly' },
      notifications: { subscriptions: true, goals: false, email: true },
    });
    assert.equal(s.currency, 'USD');
    assert.deepEqual(s.spendingLimit, { enabled: true, amount: 10_000, period: 'monthly' });
    assert.equal(s.notifications.goals, false);
    assert.equal(s.notifications.subscriptions, true);
    const p = await repos.settings.updateProfile({ fullName: 'Kevin M', phone: '8888' });
    assert.equal(p.fullName, 'Kevin M');
    assert.equal(p.phone, '8888');
    const q = await repos.settings.updateProfile({ email: 'nuevo@example.com' });
    assert.equal(q.email, 'kevin@example.com'); // cambia solo tras confirmar en Auth
  });
});

describe('usuarios y contexto', () => {
  it('cada usuario tiene su propia base y el proxy exige sesión', async () => {
    const dbs: Record<string, SqlDriver> = {};
    const ctx = createLocalContext({
      openDb: (id) => (dbs[id] ??= openNodeDriver()),
      deleteDbFile: () => undefined,
    });
    await assert.rejects(ctx.proxy().accounts.list(), /sesión expiró/);
    ctx.activate({ userId: 'a', email: 'a@x.com' });
    await ctx.proxy().accounts.create({ name: 'De A', icon: '🅰️', initialAmount: 1 });
    ctx.activate(null);
    await assert.rejects(ctx.proxy().accounts.list(), /sesión expiró/);
    ctx.activate({ userId: 'b', email: 'b@x.com' });
    assert.equal((await ctx.proxy().accounts.list()).length, 0);
    assert.notEqual(dbs.a, dbs.b);
  });
  it('eliminar cuenta llama a la nube y borra la base local', async () => {
    const calls: string[] = [];
    const ctx = createLocalContext({
      openDb: () => openNodeDriver(),
      deleteDbFile: (id) => calls.push(`wipe:${id}`),
      deleteRemoteAccount: async () => void calls.push('remote'),
    });
    ctx.activate(USER);
    await ctx.proxy().settings.deleteAccount();
    assert.deepEqual(calls, ['remote', 'wipe:user-1']);
    assert.equal(ctx.getActive(), null);
  });
});

describe('bandeja de salida', () => {
  it('cada escritura deja la fila pendiente; borrar también (la cuenta sigue ahí como borrada)', async () => {
    const { repos, db } = phone();
    const { acc } = await basics(repos);
    assert.equal(pendingCount(db), 2);
    await repos.accounts.delete(acc.id);
    assert.ok(
      db.get('select 1 as x from outbox where tbl = ? and row_id = ?', ['accounts', acc.id]),
    );
    assert.ok(
      db.get('select deleted_at from accounts where id = ? and deleted_at is not null', [acc.id]),
    );
  });
  it('una escritura que falla no deja nada a medias', async () => {
    const { repos, db } = phone();
    const { acc } = await basics(repos);
    const before = pendingCount(db);
    await assert.rejects(
      repos.transactions.create({
        type: 'expense',
        amount: 5,
        title: '',
        accountId: 'x',
        categoryId: null,
      }),
    );
    assert.equal(pendingCount(db), before);
    assert.equal((await repos.accounts.list())[0]!.balance, acc.balance);
  });
});

describe('sincronización', () => {
  it('dispositivo nuevo: baja todo, queda listo y es idempotente', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    assert.equal(isInitialized(a.db), false);
    const r = await a.sync();
    assert.equal(r.status, 'ok');
    assert.equal(isInitialized(a.db), true);
    assert.equal((await a.repos.categories.list()).length, 4);
    assert.equal((await a.repos.settings.getProfile()).fullName, 'Kevin');
    assert.equal((await a.repos.settings.getSettings()).currency, 'CRC');
    const again = await a.sync();
    assert.equal(again.status, 'ok');
    assert.equal((await a.repos.categories.list()).length, 4);
  });

  it('sube lo creado sin internet y otro teléfono lo recibe igual (incluidos saldos)', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    await a.sync();
    server.online = false;
    const { acc, cat } = await basics(a.repos);
    await a.repos.transactions.create({
      type: 'expense',
      amount: 1_500,
      title: 'Comida',
      accountId: acc.id,
      categoryId: cat.id,
      icon: '🍔',
    });
    const offline = await a.sync();
    assert.equal(offline.status, 'offline');
    assert.ok(pendingCount(a.db) >= 3, 'nada se perdió');
    server.online = true;
    const online = await a.sync();
    assert.equal(online.status, 'ok');
    assert.equal(pendingCount(a.db), 0);

    const b = phone(server);
    await b.sync();
    const accounts = await b.repos.accounts.list();
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0]!.balance, 8_500);
    const [t] = await b.repos.transactions.list();
    assert.equal(t!.title, 'Comida');
    assert.equal(t!.icon, '🍔');
    assert.equal(t!.categoryLabel, 'Mascotas');
  });

  it('un movimiento nunca llega antes que su cuenta (orden de dependencias)', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    await a.sync();
    const { acc } = await basics(a.repos);
    await a.repos.transactions.create({
      type: 'income',
      amount: 10,
      title: 't',
      accountId: acc.id,
      categoryId: null,
    });
    const r = await a.sync();
    assert.equal(r.status, 'ok');
    assert.equal(deadCount(a.db), 0);
    assert.equal(server.tables.transactions.length, 1);
  });

  it('borrados lógicos viajan: otro teléfono ve la cuenta y sus movimientos borrados', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    const b = phone(server);
    await a.sync();
    const { acc } = await basics(a.repos);
    await a.repos.transactions.create({
      type: 'expense',
      amount: 10,
      title: 't',
      accountId: acc.id,
      categoryId: null,
    });
    await a.sync();
    await b.sync();
    assert.equal((await b.repos.accounts.list()).length, 1);
    await a.repos.accounts.delete(acc.id);
    await a.sync();
    await b.sync();
    assert.equal((await b.repos.accounts.list()).length, 0);
    assert.equal((await b.repos.transactions.list()).length, 0);
    assert.equal(await b.repos.accounts.getTotalBalance(), 0);
  });

  it('conflictos: gana el último en llegar al servidor y un cambio local pendiente no se pisa al bajar', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    const b = phone(server);
    await a.sync();
    const acc = await a.repos.accounts.create({ name: 'Original', icon: '🏦', initialAmount: 0 });
    await a.sync();
    await b.sync();
    const bAcc = (await b.repos.accounts.list())[0]!;
    assert.equal(bAcc.name, 'Original');
    // A cambia el nombre y sube; B (sin haber bajado) cambia el suyo y sube después → gana B
    a.db.run("update accounts set name = 'Nombre de A', updated_at = ? where id = ?", [
      new Date().toISOString(),
      acc.id,
    ]);
    (await import('../src/data/local/repositories')).markDirty(a.db, 'accounts', acc.id);
    await a.sync();
    b.db.run("update accounts set name = 'Nombre de B', updated_at = ? where id = ?", [
      new Date().toISOString(),
      bAcc.id,
    ]);
    (await import('../src/data/local/repositories')).markDirty(b.db, 'accounts', bAcc.id);
    // B baja primero: su cambio pendiente NO se pisa; luego sube y gana
    await b.sync();
    assert.equal((await b.repos.accounts.list())[0]!.name, 'Nombre de B');
    await a.sync();
    assert.equal((await a.repos.accounts.list())[0]!.name, 'Nombre de B');
  });

  it('error permanente: la fila se aparta sin bloquear las demás; error de red: se reintenta', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    await a.sync();
    await a.repos.goals.create({ name: 'G', icon: '🎯', targetAmount: 10, initialAmount: 0 });
    server.failWith = '23514 violates check constraint';
    await a.sync();
    assert.equal(deadCount(a.db), 1);
    server.failWith = null;
    await a.repos.goals.create({ name: 'G2', icon: '🎯', targetAmount: 10, initialAmount: 0 });
    const r = await a.sync();
    assert.equal(r.status, 'ok');
    assert.equal(server.tables.goals.length, 1, 'solo la fila sana subió');
    assert.equal(pendingCount(a.db), 0);
  });

  it('sin la migración (sin updated_at/deleted_at): importa una vez y NO sube (aviso de sin respaldo)', async () => {
    const server = new FakeServer();
    server.hasCols = false;
    server.seedNewUser(USER.userId, USER.email);
    server.tables.accounts.push({
      id: 'srv-acc',
      name: 'Antigua',
      description: null,
      icon: '🏦',
      initial_amount: 500,
      created_at: '2026-10-01T00:00:00+00:00',
    });
    const a = phone(server);
    const r = await a.sync();
    assert.equal(r.status, 'no-backup');
    assert.equal(isInitialized(a.db), true);
    assert.equal((await a.repos.accounts.list())[0]!.name, 'Antigua');
    await a.repos.accounts.create({ name: 'Nueva', icon: '💵', initialAmount: 1 });
    const again = await a.sync();
    assert.equal(again.status, 'no-backup');
    assert.equal(server.upserts, 0, 'no se subió nada');
    assert.equal(
      pendingCount(a.db),
      1,
      'el cambio sigue pendiente para cuando exista la migración',
    );
  });

  it('ajustes y perfil: se suben y se bajan', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    const b = phone(server);
    await a.sync();
    await a.repos.settings.updateSettings({ currency: 'USD', appearance: 'dark' });
    await a.repos.settings.updateProfile({ fullName: 'Nombre nuevo' });
    await a.sync();
    await b.sync();
    assert.equal((await b.repos.settings.getSettings()).currency, 'USD');
    assert.equal((await b.repos.settings.getSettings()).appearance, 'dark');
    assert.equal((await b.repos.settings.getProfile()).fullName, 'Nombre nuevo');
  });

  it('un teléfono recuperado (base borrada) vuelve a tener todo tras iniciar sesión', async () => {
    const server = new FakeServer();
    server.seedNewUser(USER.userId, USER.email);
    const a = phone(server);
    await a.sync();
    const { acc } = await basics(a.repos);
    await a.repos.transactions.create({
      type: 'expense',
      amount: 250,
      title: 'x',
      accountId: acc.id,
      categoryId: null,
    });
    await a.repos.goals.create({ name: 'Meta', icon: '🎯', targetAmount: 100, initialAmount: 5 });
    await a.sync();
    const fresh = phone(server); // teléfono nuevo / app reinstalada
    await fresh.sync();
    assert.equal(await fresh.repos.accounts.getTotalBalance(), 9_750);
    assert.equal((await fresh.repos.goals.list())[0]!.name, 'Meta');
    assert.equal((await fresh.repos.transactions.list()).length, 1);
  });
});

describe('copia de respaldo (JSON)', () => {
  it('exportar → importar en otro teléfono deja los mismos datos', async () => {
    const a = phone();
    ensureDefaults(a.db, USER);
    const { acc, cat } = await basics(a.repos);
    await a.repos.transactions.create({
      type: 'expense',
      amount: 1_000,
      title: 'Perro',
      accountId: acc.id,
      categoryId: cat.id,
      icon: '🦴',
    });
    await a.repos.subscriptions.create({
      name: 'S',
      icon: '📺',
      cost: 1,
      status: 'active',
      plan: 'weekly',
    });
    await a.repos.goals.create({ name: 'G', icon: '🎯', targetAmount: 50, initialAmount: 5 });
    await a.repos.settings.updateSettings({ currency: 'USD' });
    const text = serializeBackup(buildBackup(a.db));
    assert.ok(!/token|password|access_token/i.test(text), 'sin datos de acceso');

    const b = phone();
    ensureDefaults(b.db, USER);
    await b.repos.accounts.create({ name: 'Será reemplazada', icon: '🗑️', initialAmount: 1 });
    restoreBackup(b.db, parseBackup(text), USER.userId);
    assert.deepEqual(await b.repos.accounts.list(), await a.repos.accounts.list());
    assert.deepEqual(await b.repos.transactions.list(), await a.repos.transactions.list());
    assert.deepEqual(await b.repos.categories.list(), await a.repos.categories.list());
    assert.deepEqual(await b.repos.goals.list(), await a.repos.goals.list());
    assert.equal((await b.repos.settings.getSettings()).currency, 'USD');
    assert.ok(pendingCount(b.db) > 0, 'queda pendiente de subir (también los borrados)');
  });
  it('rechaza archivos dañados sin tocar nada', async () => {
    const a = phone();
    await basics(a.repos);
    assert.throws(() => parseBackup('no es json'), /no es una copia/);
    assert.throws(() => parseBackup('{"app":"otra"}'), /no es una copia/);
    const good = buildBackup(a.db);
    const broken = {
      ...good,
      transactions: [
        {
          id: 't',
          account_id: 'zzz',
          category_id: null,
          type: 'expense',
          title: '',
          amount: 5,
          icon: null,
          occurred_at: 'x',
          created_at: 'x',
        },
      ],
    };
    assert.throws(() => parseBackup(JSON.stringify(broken)), /sin cuenta/);
    assert.equal((await a.repos.accounts.list()).length, 1);
  });
});
