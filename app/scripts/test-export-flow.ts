/**
 * Integración REAL (v1.4.0): Excel de movimientos con los repositorios reales y la paginación completa.
 * Uso: npm run test:export-flow · Crea un usuario @pigxel-test.dev (purgar desde el panel).
 */
import { createClient } from '@supabase/supabase-js';
import { strFromU8, unzipSync } from 'fflate';

import type { Database } from '../src/data/supabase/database.types';
import { createRepositoriesFromClient } from '../src/data/supabase/factory';
import { prepareMovementsExport } from '../src/features/export/prepare';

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

async function main() {
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const repos = createRepositoriesFromClient(client);
  const stamp = Date.now();
  await repos.auth.signUp({
    name: 'Usuario Excel',
    email: `qa-export-${stamp}@pigxel-test.dev`,
    password: 'Pigxel-Test-1234',
  });

  const empty = await prepareMovementsExport(repos, 'all');
  check('sin movimientos: avisa y no genera archivo', empty.status === 'empty');

  const account = await repos.accounts.create({
    name: 'BCR',
    icon: '🏦',
    initialAmount: 100_000,
    description: null,
  });
  await repos.transactions.create({
    type: 'income',
    amount: 20_000,
    title: 'Sueldo',
    accountId: account.id,
    categoryId: null,
  });
  await repos.transactions.create({
    type: 'expense',
    amount: 4_500,
    title: 'Café & pan',
    accountId: account.id,
    categoryId: null,
  });
  // Un movimiento viejo (hace 120 días) para probar los periodos.
  const old = new Date(Date.now() - 120 * 24 * 3600 * 1000);
  await client.from('transactions').insert({
    type: 'expense',
    amount: 999,
    title: 'Antiguo',
    account_id: account.id,
    occurred_at: old.toISOString(),
  });

  const month = await prepareMovementsExport(repos, 'month');
  check('último mes: 2 movimientos', month.status === 'ready' && month.count === 2);
  const all = await prepareMovementsExport(repos, 'all');
  check('todo: 3 movimientos', all.status === 'ready' && all.count === 3);
  if (month.status !== 'ready' || all.status !== 'ready') throw new Error('sin archivo');

  check('firma zip PK', month.bytes[0] === 0x50 && month.bytes[1] === 0x4b);
  check(
    'nombre Pigxel-movimientos-AAAA-MM-DD.xlsx',
    /^Pigxel-movimientos-\d{4}-\d{2}-\d{2}\.xlsx$/.test(month.fileName),
  );
  const sheet = strFromU8(unzipSync(month.bytes)['xl/worksheets/sheet1.xml']!);
  check(
    'filas esperadas (Sueldo +20000, Café & pan −4500) y texto escapado',
    sheet.includes('<v>20000</v>') &&
      sheet.includes('<v>-4500</v>') &&
      sheet.includes('Café &amp; pan'),
  );
  check(
    'no contiene ids internos ni correos',
    !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(sheet) && !sheet.includes('@'),
  );
  const summary = strFromU8(unzipSync(month.bytes)['xl/worksheets/sheet2.xml']!);
  check(
    'resumen: ingresos 20000, gastos 4500, balance 15500',
    summary.includes('<v>20000</v>') &&
      summary.includes('<v>4500</v>') &&
      summary.includes('<v>15500</v>'),
  );

  await repos.auth.signOut();
  console.log(
    `\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`} · usuario: qa-export-${stamp}@pigxel-test.dev`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('💥 Error inesperado:', e);
  process.exit(1);
});
