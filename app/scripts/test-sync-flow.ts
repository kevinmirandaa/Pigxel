/**
 * Integración REAL de la sincronización (v1.9.0): dos "teléfonos" (SQLite en memoria) contra Supabase con los dos
 * usuarios fijos de prueba. Requiere la migración `20261008000001_sync_columns.sql`; sin ella solo comprueba la
 * importación inicial y avisa. Uso: npm run test:sync-flow · Limpia los datos de A y B al terminar.
 */
import { createLocalContext, ensureDefaults } from '../src/data/local/context';
import { markDirty } from '../src/data/local/repositories';
import { isInitialized, pendingCount, runSync } from '../src/data/local/sync/engine';
import { createSupabaseRemote } from '../src/data/local/sync/supabaseRemote';
import { openNodeDriver } from './lib/nodeSqliteDriver';
import {
  registerCleanup,
  requireTestUsers,
  runCleanup,
  signInTestUser,
  snapshotProfile,
  type TestUser,
} from './lib/test-users';

requireTestUsers(['A', 'B']);

let failures = 0;
let step = 0;
function check(label: string, ok: boolean, detail = '') {
  step += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? '✅' : '❌'} ${step}. ${label}${detail ? ` → ${detail}` : ''}`);
}

function phoneFor(user: TestUser) {
  const ctx = createLocalContext({ openDb: () => openNodeDriver(), deleteDbFile: () => undefined });
  const me = { userId: user.userId, email: user.email };
  ctx.activate(me);
  const active = ctx.getActive()!;
  const remote = createSupabaseRemote(user.client);
  return {
    db: active.db,
    repos: active.repos,
    sync: async () => {
      const r = await runSync(active.db, remote, user.userId);
      if (isInitialized(active.db)) ensureDefaults(active.db, me);
      return r;
    },
  };
}

async function liveCount(user: TestUser, table: string): Promise<number> {
  const { count, error } = await user.client
    .from(table as 'accounts')
    .select('id', { count: 'exact', head: true })
    .is('deleted_at', null);
  if (error) throw new Error(`${table}: ${error.message}`);
  return count ?? 0;
}

async function main() {
  const UA = await signInTestUser('A');
  const UB = await signInTestUser('B');
  registerCleanup([UA, UB], { A: await snapshotProfile(UA), B: await snapshotProfile(UB) });
  const remote = createSupabaseRemote(UA.client);
  const hasCols = await remote.hasSyncColumns();

  // 1) Teléfono nuevo: descarga lo que ya existe (categorías, perfil y ajustes creados por el servidor)
  const p1 = phoneFor(UA);
  const first = await p1.sync();
  check('primer teléfono: importación inicial', isInitialized(p1.db), first.status);
  check(
    'trae las 8 categorías, el perfil y los ajustes',
    (await p1.repos.categories.list()).length === 8 &&
      !!(await p1.repos.settings.getProfile()).email,
  );

  if (!hasCols) {
    console.log(
      '\n⚠️  La migración 20261008000001_sync_columns.sql NO está aplicada: sin ella no hay respaldo en la nube.\n' +
        '   Se comprobó solo la importación inicial. Aplica la migración y vuelve a correr esta prueba.',
    );
    check('sin migración: el motor avisa "sin respaldo" y no sube', first.status === 'no-backup');
    await runCleanup();
    console.log(
      `\n${failures === 0 ? '🎉 Todo OK (parcial: falta la migración)' : `⚠️ ${failures} fallo(s)`}`,
    );
    process.exit(failures === 0 ? 0 : 1);
  }

  // 2) Escribir "sin internet" y subir
  const acc = await p1.repos.accounts.create({
    name: 'Sync BCR',
    icon: '🏦',
    initialAmount: 20_000,
  });
  const cat = await p1.repos.categories.create({ name: 'Sync Mascotas', icon: '🐶' });
  await p1.repos.transactions.create({
    type: 'expense',
    amount: 1_500,
    title: 'Croquetas',
    accountId: acc.id,
    categoryId: cat.id,
    icon: '🦴',
  });
  await p1.repos.transactions.create({
    type: 'income',
    amount: 500,
    title: 'Venta',
    accountId: acc.id,
    categoryId: null,
  });
  await p1.repos.subscriptions.create({
    name: 'Sync Netflix',
    icon: '📺',
    cost: 6_000,
    status: 'active',
    plan: 'monthly',
  });
  await p1.repos.goals.create({
    name: 'Sync Meta',
    icon: '🎯',
    targetAmount: 1_000,
    initialAmount: 100,
  });
  await p1.repos.settings.updateSettings({ currency: 'USD' });
  check('lo creado queda pendiente', pendingCount(p1.db) >= 7, String(pendingCount(p1.db)));
  const up = await p1.sync();
  check(
    'sube todo sin errores',
    up.status === 'ok' && pendingCount(p1.db) === 0,
    `${up.status} subidas:${up.pushed}`,
  );
  check(
    'el servidor tiene la cuenta, la categoría, 2 movimientos, 1 suscripción y 1 objetivo',
    (await liveCount(UA, 'accounts')) === 1 &&
      (await liveCount(UA, 'transactions')) === 2 &&
      (await liveCount(UA, 'subscriptions')) === 1 &&
      (await liveCount(UA, 'goals')) === 1 &&
      (await liveCount(UA, 'categories')) === 9,
  );
  const { data: bal } = await UA.client
    .from('account_balances')
    .select('balance')
    .eq('account_id', acc.id)
    .single();
  check(
    'el saldo del servidor coincide con el local (19.000)',
    bal?.balance === 19_000 && (await p1.repos.accounts.getTotalBalance()) === 19_000,
    String(bal?.balance),
  );

  // 3) Segundo teléfono (app reinstalada): recupera todo
  const p2 = phoneFor(UA);
  await p2.sync();
  const t2 = await p2.repos.transactions.list();
  check(
    'otro teléfono recupera cuentas, movimientos, suscripción, objetivo y ajustes',
    (await p2.repos.accounts.getTotalBalance()) === 19_000 &&
      t2.length === 2 &&
      (await p2.repos.subscriptions.list()).length === 1 &&
      (await p2.repos.goals.list()).length === 1 &&
      (await p2.repos.settings.getSettings()).currency === 'USD',
  );
  check(
    'el emoji propio del movimiento viaja',
    t2.some((t) => t.icon === '🦴'),
  );

  // 4) Borrar en el teléfono 1 → desaparece en el 2
  await p1.repos.accounts.delete(acc.id);
  await p1.sync();
  check(
    'servidor: la cuenta y sus movimientos quedan borrados (lógico)',
    (await liveCount(UA, 'accounts')) === 0 && (await liveCount(UA, 'transactions')) === 0,
  );
  const { data: balGone } = await UA.client
    .from('account_balances')
    .select('balance')
    .eq('account_id', acc.id);
  check('la vista de saldos ignora la cuenta borrada', (balGone ?? []).length === 0);
  await p2.sync();
  check(
    'otro teléfono la ve borrada',
    (await p2.repos.accounts.list()).length === 0 &&
      (await p2.repos.transactions.list()).length === 0,
  );

  // 5) Una categoría borrada no bloquea reutilizar su nombre
  await p1.repos.categories.delete(cat.id);
  await p1.sync();
  await p1.repos.categories.create({ name: 'Sync Mascotas', icon: '🐱' });
  const again = await p1.sync();
  check(
    'se puede volver a crear una categoría borrada (nombre libre en el servidor)',
    again.status === 'ok' && again.dead === 0,
    `${again.status} dead:${again.dead}`,
  );

  // 6) Cambios de ajustes entre teléfonos
  await p2.repos.settings.updateSettings({ appearance: 'dark' });
  await p2.sync();
  await p1.sync();
  check(
    'un ajuste cambiado en un teléfono llega al otro',
    (await p1.repos.settings.getSettings()).appearance === 'dark',
  );

  // 7) Aislamiento entre usuarios
  const pb = phoneFor(UB);
  await pb.sync();
  check(
    'el usuario B no ve nada de A',
    (await pb.repos.goals.list()).length === 0 &&
      (await pb.repos.categories.list()).every((c) => !c.name.startsWith('Sync')),
  );

  // 8) Idempotencia
  const noop = await p1.sync();
  check(
    'repetir la sincronización no duplica ni falla',
    noop.status === 'ok' && (await liveCount(UA, 'subscriptions')) === 1,
  );
  markDirty(p1.db, 'goals', (await p1.repos.goals.list())[0]!.id);
  await p1.sync();
  check('volver a subir una fila ya subida no duplica', (await liveCount(UA, 'goals')) === 1);

  await runCleanup();
  console.log(`\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error('💥 Error inesperado:', e);
  await runCleanup().catch(() => undefined);
  process.exit(1);
});
