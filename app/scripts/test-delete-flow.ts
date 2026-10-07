/**
 * Integración REAL (v1.1.0): borrar cuentas, categorías, suscripciones y objetivos con los repositorios reales.
 * Comprueba el efecto real (cuenta → borra sus movimientos; categoría → movimientos quedan sin categoría) y que la
 * RLS impide borrar datos de otro usuario. Uso: npm run test:delete-flow · Crea usuarios @pigxel-test.dev.
 */
import { createClient } from '@supabase/supabase-js';

import type { Database } from '../src/data/supabase/database.types';
import { createRepositoriesFromClient } from '../src/data/supabase/factory';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;
if (!url || !key) throw new Error('Falta EXPO_PUBLIC_SUPABASE_URL / ANON_KEY en .env');

let failures = 0;
let step = 0;
function check(label: string, ok: boolean, detail = '') {
  step += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? '✅' : '❌'} ${step}. ${label}${detail ? ` → ${detail}` : ''}`);
}
const newRepos = () =>
  createRepositoriesFromClient(
    createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }),
  );
async function rejects(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

async function main() {
  const stamp = Date.now();
  const password = 'Pigxel-Test-1234';
  const A = newRepos();
  const B = newRepos();
  await A.auth.signUp({
    name: 'Usuario Borrado',
    email: `qa-del-${stamp}@pigxel-test.dev`,
    password,
  });
  await B.auth.signUp({
    name: 'Otro Usuario',
    email: `qa-del-b-${stamp}@pigxel-test.dev`,
    password,
  });

  const acc1 = await A.accounts.create({ name: 'Cuenta 1', icon: '🏦', initialAmount: 100000 });
  const acc2 = await A.accounts.create({ name: 'Cuenta 2', icon: '💵', initialAmount: 50000 });
  const cat = await A.categories.create({ name: 'Borrable', icon: '🧪' });
  await A.transactions.create({
    type: 'expense',
    amount: 1000,
    title: 'a',
    accountId: acc1.id,
    categoryId: cat.id,
  });
  await A.transactions.create({
    type: 'expense',
    amount: 2000,
    title: 'b',
    accountId: acc1.id,
    categoryId: cat.id,
  });
  await A.transactions.create({
    type: 'income',
    amount: 3000,
    title: 'c',
    accountId: acc2.id,
    categoryId: null,
  });

  check('cuenta 1 tiene 2 movimientos', (await A.accounts.countTransactions(acc1.id)) === 2);
  check('categoría tiene 2 movimientos', (await A.categories.countTransactions(cat.id)) === 2);

  // RLS: el usuario B no puede borrar lo de A
  const rls = await rejects(() => B.accounts.delete(acc1.id));
  check(
    'RLS: otro usuario no puede borrar mi cuenta',
    rls === 'No encontramos ese elemento',
    String(rls),
  );
  check(
    'RLS: la cuenta sigue ahí',
    (await A.accounts.list()).some((a) => a.id === acc1.id),
  );
  check(
    'RLS: otro usuario ve 0 movimientos de mi cuenta',
    (await B.accounts.countTransactions(acc1.id)) === 0,
  );

  // Categoría: movimientos quedan sin categoría
  await A.categories.delete(cat.id);
  const afterCat = await A.transactions.list();
  check('categoría borrada', !(await A.categories.list()).some((c) => c.id === cat.id));
  check(
    'sus 2 movimientos se conservan',
    afterCat.filter((t) => t.accountId === acc1.id).length === 2,
  );
  check(
    '…y quedan sin categoría',
    afterCat.filter((t) => t.accountId === acc1.id).every((t) => t.categoryId === null),
    afterCat.map((t) => t.categoryLabel).join(', '),
  );

  // Cuenta: se borran sus movimientos y cambia el saldo total
  const totalBefore = await A.accounts.getTotalBalance();
  await A.accounts.delete(acc1.id);
  const afterAcc = await A.transactions.list();
  check('cuenta borrada', !(await A.accounts.list()).some((a) => a.id === acc1.id));
  check(
    'sus movimientos se borraron; los de la otra cuenta no',
    afterAcc.length === 1 && afterAcc[0]!.accountId === acc2.id,
    `${afterAcc.length}`,
  );
  const totalAfter = await A.accounts.getTotalBalance();
  check(
    'saldo total = solo la cuenta restante (53.000)',
    totalAfter === 53000,
    `${totalBefore} → ${totalAfter}`,
  );

  // Movimiento: borrarlo devuelve el saldo de su cuenta; otro usuario no puede borrarlo
  const [tx] = await A.transactions.list();
  const accBefore = (await A.accounts.list()).find((a) => a.id === acc2.id)!.balance;
  const rlsTx = await rejects(() => B.transactions.delete(tx!.id));
  check(
    'RLS: otro usuario no puede borrar mi movimiento',
    rlsTx === 'No encontramos ese elemento',
    String(rlsTx),
  );
  await A.transactions.delete(tx!.id);
  const accAfter = (await A.accounts.list()).find((a) => a.id === acc2.id)!.balance;
  check('movimiento borrado', (await A.transactions.list()).length === 0);
  check(
    'el saldo de la cuenta se recalcula sin el ingreso (53.000 → 50.000)',
    accBefore === 53000 && accAfter === 50000,
    `${accBefore} → ${accAfter}`,
  );

  // Suscripción y objetivo
  const sub = await A.subscriptions.create({
    name: 'S',
    icon: '📺',
    cost: 100,
    status: 'active',
    plan: 'monthly',
  });
  const goal = await A.goals.create({
    name: 'G',
    icon: '🎯',
    targetAmount: 100,
    initialAmount: 10,
  });
  await A.subscriptions.delete(sub.id);
  await A.goals.delete(goal.id);
  check('suscripción borrada', (await A.subscriptions.list()).length === 0);
  check('objetivo borrado', (await A.goals.list()).length === 0);
  check(
    'borrar algo inexistente da un mensaje claro',
    (await rejects(() => A.goals.delete(goal.id))) === 'No encontramos ese elemento',
  );

  await A.auth.signOut();
  await B.auth.signOut();
  console.log(
    `\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`} · usuarios: qa-del-${stamp}@…, qa-del-b-${stamp}@… (@pigxel-test.dev)`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('💥 Error inesperado:', e);
  process.exit(1);
});
