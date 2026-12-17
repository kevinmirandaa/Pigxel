/// <reference types="node" />
/**
 * Pruebas de los datos locales (sin React Native): npm run test:local
 * Usa SQLite real en memoria (`node:sqlite`).
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import { createLocalAuth, type PasswordHasher } from '../src/data/local/auth';
import { createLocalContext, ensureDefaults } from '../src/data/local/context';
import type { SqlDriver } from '../src/data/local/driver';
import type { LocalRepos } from '../src/data/local/repositories';
import { AUTH_MIGRATIONS, migrate, SCHEMA_VERSION } from '../src/data/local/schema';
import {
  buildBackup,
  parseBackup,
  restoreBackup,
  serializeBackup,
} from '../src/features/backup/backup';
import { openNodeDriver } from './lib/nodeSqliteDriver';

const USER = { userId: 'user-1', email: 'kevin@example.com' };

/** Un "teléfono": base SQLite en memoria + repositorios + contexto. */
function phone() {
  const ctx = createLocalContext({
    openDb: () => openNodeDriver(),
    deleteDbFile: () => undefined,
    userName: () => 'Kevin',
    changeEmail: () => undefined,
  });
  ctx.activate(USER);
  const active = ctx.getActive()!;
  return { ctx, db: active.db, repos: active.repos };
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
    const tables = db
      .all<{ name: string }>("select name from sqlite_master where type = 'table' order by name")
      .map((t) => t.name);
    assert.deepEqual(tables, [
      'accounts',
      'categories',
      'goals',
      'profile',
      'settings',
      'subscriptions',
      'transactions',
    ]);
    assert.equal(db.get<{ foreign_keys: number }>('pragma foreign_keys')?.foreign_keys, 1);
  });
  it('un usuario nuevo arranca con perfil, ajustes y 8 categorías', async () => {
    const { repos } = phone();
    assert.equal((await repos.settings.getProfile()).fullName, 'Kevin');
    assert.equal((await repos.settings.getSettings()).currency, 'CRC');
    assert.equal((await repos.categories.list()).length, 8);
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
      [
        'Alimentación',
        'Ángel',
        'Compras',
        'Educación',
        'Entretenimiento',
        'Hogar',
        'Otros',
        'Salud',
        'Transporte',
        'Zeta',
      ],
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
      `insert into transactions (id, account_id, type, title, amount, occurred_at, created_at)
       values ('old', ?, 'expense', 'viejo', 999, '2020-01-01T10:00:00.000Z', '2020-01-01T10:00:00.000Z')`,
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
  it('ajustes y perfil se guardan y se leen; cambiar el correo actualiza el perfil', async () => {
    const { repos } = phone();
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
    assert.equal(q.email, 'nuevo@example.com');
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
  it('eliminar cuenta borra la base y el usuario', async () => {
    const calls: string[] = [];
    const ctx = createLocalContext({
      openDb: () => openNodeDriver(),
      deleteDbFile: (id) => calls.push(`base:${id}`),
      deleteUser: (id) => calls.push(`usuario:${id}`),
    });
    ctx.activate(USER);
    await ctx.proxy().settings.deleteAccount();
    assert.deepEqual(calls, ['base:user-1', 'usuario:user-1']);
    assert.equal(ctx.getActive(), null);
  });
});

const hasher: PasswordHasher = {
  newSalt: () => randomUUID(),
  hash: async (password, salt) => createHash('sha256').update(`${salt}:${password}`).digest('hex'),
};

function auth(db: SqlDriver = openNodeDriver()) {
  migrate(db, AUTH_MIGRATIONS);
  return { db, auth: createLocalAuth(db, hasher) };
}

describe('cuentas locales', () => {
  const input = { name: 'Kevin', email: ' Kevin@Example.com ', password: 'Clave1234' };

  it('crear entra directo, la sesión persiste y la contraseña no se guarda', async () => {
    const a = auth();
    const session = await a.auth.signUp(input);
    assert.equal(session.email, 'kevin@example.com');
    assert.deepEqual(await auth(a.db).auth.getSession(), session, 'sobrevive al reinicio');
    assert.doesNotMatch(JSON.stringify(a.db.all('select * from users')), /Clave1234/);
    await assert.rejects(a.auth.signUp(input), /Ya existe una cuenta/);
  });

  it('entrar, salir y avisar a quien escucha', async () => {
    const a = auth();
    const seen: (string | null)[] = [];
    a.auth.onAuthStateChange((s) => seen.push(s?.email ?? null));
    await a.auth.signUp(input);
    await a.auth.signOut();
    assert.equal(await a.auth.getSession(), null);
    await assert.rejects(a.auth.signIn({ email: input.email, password: 'mala' }), /incorrectos/);
    await assert.rejects(a.auth.signIn({ email: 'x@y.co', password: 'mala' }), /incorrectos/);
    await a.auth.signIn({ email: 'kevin@example.com', password: 'Clave1234' });
    assert.deepEqual(seen, ['kevin@example.com', null, 'kevin@example.com']);
  });

  it('cambiar contraseña y correo, y eliminar el usuario', async () => {
    const a = auth();
    const { userId } = await a.auth.signUp(input);
    await assert.rejects(
      a.auth.changePassword({ currentPassword: 'mala', newPassword: 'Otra12345' }),
      /actual es incorrecta/,
    );
    await a.auth.changePassword({ currentPassword: 'Clave1234', newPassword: 'Otra12345' });
    a.auth.changeEmail(userId, 'nuevo@example.com');
    await a.auth.signOut();
    await a.auth.signIn({ email: 'nuevo@example.com', password: 'Otra12345' });
    const other = await a.auth.signUp({ ...input, email: 'otra@example.com' });
    assert.throws(() => a.auth.changeEmail(other.userId, 'nuevo@example.com'), /Ya existe/);
    a.auth.deleteUser(other.userId);
    assert.equal(await a.auth.getSession(), null);
    assert.equal(a.auth.userName(other.userId), undefined);
  });
});

describe('copia de respaldo (JSON)', () => {
  it('exportar → importar en otro teléfono deja los mismos datos', async () => {
    const a = phone();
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
    await b.repos.accounts.create({ name: 'Será reemplazada', icon: '🗑️', initialAmount: 1 });
    restoreBackup(b.db, parseBackup(text));
    assert.deepEqual(await b.repos.accounts.list(), await a.repos.accounts.list());
    assert.deepEqual(await b.repos.transactions.list(), await a.repos.transactions.list());
    assert.deepEqual(await b.repos.categories.list(), await a.repos.categories.list());
    assert.deepEqual(await b.repos.goals.list(), await a.repos.goals.list());
    assert.equal((await b.repos.settings.getSettings()).currency, 'USD');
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
