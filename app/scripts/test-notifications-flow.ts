/**
 * Integración REAL (v1.3.0): pagar suscripción (markPaid) y abonar a objetivos (contribute) con los repositorios
 * reales. Uso: npm run test:notifications-flow · Crea un usuario @pigxel-test.dev (purgar desde el panel).
 */
import { createClient } from '@supabase/supabase-js';

import type { Database } from '../src/data/supabase/database.types';
import { createRepositoriesFromClient } from '../src/data/supabase/factory';
import { createGoalSchema } from '../src/features/goals/schemas';
import { createSubscriptionSchema } from '../src/features/subscriptions/schemas';
import { firstChargeDate } from '../src/features/subscriptions/firstCharge';
import { buildInbox } from '../src/features/notifications/inbox';
import { toLocalDateString } from '../src/lib/planPeriod';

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
    name: 'Usuario Avisos',
    email: `qa-notif-${stamp}@pigxel-test.dev`,
    password: 'Pigxel-Test-1234',
  });

  const today = new Date();
  const todayKey = toLocalDateString(today);

  // Suscripción con primer cobro HOY
  const sub = await repos.subscriptions.create(
    createSubscriptionSchema.parse({
      name: 'Netflix',
      icon: '📺',
      cost: '5000',
      status: 'active',
      plan: 'monthly',
      firstChargeAt: firstChargeDate('today', 'monthly', today),
    }),
  );
  check(
    'suscripción con primer cobro hoy',
    toLocalDateString(new Date(sub.nextChargeAt)) === todayKey,
    sub.nextChargeAt,
  );
  const settings = await repos.settings.getSettings();
  const inbox = buildInbox({
    subscriptions: await repos.subscriptions.list(),
    goals: await repos.goals.list(),
    prefs: settings.notifications,
    seen: {},
    today,
  });
  check(
    'la bandeja muestra la suscripción que se cobra hoy',
    inbox.some((i) => i.kind === 'subscription' && i.subscription.id === sub.id),
  );

  // Pagar → avanza un mes y sale de la bandeja
  const paid = await repos.subscriptions.markPaid(sub.id);
  const expected = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const lastDay = new Date(expected.getFullYear(), expected.getMonth() + 1, 0).getDate();
  const expectedKey = toLocalDateString(
    new Date(expected.getFullYear(), expected.getMonth(), Math.min(today.getDate(), lastDay)),
  );
  check(
    'markPaid avanza la próxima fecha un mes',
    toLocalDateString(new Date(paid.nextChargeAt)) === expectedKey,
    paid.nextChargeAt,
  );
  const after = buildInbox({
    subscriptions: await repos.subscriptions.list(),
    goals: [],
    prefs: settings.notifications,
    seen: {},
    today,
  });
  check('tras pagar ya no aparece en la bandeja', after.length === 0);
  check(
    'markPaid de algo inexistente da un mensaje claro',
    await repos.subscriptions.markPaid('00000000-0000-0000-0000-000000000000').then(
      () => false,
      (e: Error) => /No encontramos/.test(e.message),
    ),
  );

  // Objetivo: abonar con tope y mínimo
  const goal = await repos.goals.create(
    createGoalSchema.parse({
      name: 'Viaje',
      icon: '✈️',
      targetAmount: '100000',
      initialAmount: '0',
    }),
  );
  const g1 = await repos.goals.contribute(goal.id, 50_000);
  check('abono de ¢50.000 → 50 %', g1.currentAmount === 50_000 && g1.progressPercent === 50);
  const g2 = await repos.goals.contribute(goal.id, 80_000);
  check(
    'abono que excede la meta se limita a la meta (100 %)',
    g2.currentAmount === 100_000 && g2.progressPercent === 100,
    String(g2.currentAmount),
  );
  for (const bad of [0, -5, 1.5]) {
    check(
      `abono inválido (${bad}) rechazado`,
      await repos.goals.contribute(goal.id, bad).then(
        () => false,
        () => true,
      ),
    );
  }
  check(
    'abonar a un objetivo inexistente da un mensaje claro',
    await repos.goals.contribute('00000000-0000-0000-0000-000000000000', 10).then(
      () => false,
      (e: Error) => /No encontramos/.test(e.message),
    ),
  );
  check(
    'el abono no movió dinero de ninguna cuenta',
    (await repos.accounts.getTotalBalance()) === 0,
  );

  await repos.auth.signOut();
  console.log(
    `\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`} · usuario: qa-notif-${stamp}@pigxel-test.dev`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('💥 Error inesperado:', e);
  process.exit(1);
});
