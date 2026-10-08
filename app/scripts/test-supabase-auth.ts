/**
 * Prueba de integración REAL contra el proyecto Supabase de .env (Auth + Ajustes + RLS).
 * Uso: npm run test:supabase
 * Usa los DOS usuarios de prueba fijos y confirmados de `.env.test` (ver scripts/lib/test-users.ts): no crea
 * usuarios nuevos y deja los datos limpios al terminar.
 */
import { createAuthRepository } from '../src/data/supabase/repositories/auth';
import { createSettingsRepository } from '../src/data/supabase/repositories/settings';
import {
  cleanup,
  newClient,
  requireTestUsers,
  resetUserData,
  signInTestUser,
  snapshotProfile,
  type ProfileSnapshot,
} from './lib/test-users';

requireTestUsers(['A', 'B']);

let failures = 0;
let step = 0;
function check(label: string, ok: boolean, detail = '') {
  step += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? '✅' : '❌'} ${step}. ${label}${detail ? ` → ${detail}` : ''}`);
}
async function expectError(label: string, fn: () => Promise<unknown>, expected: string) {
  try {
    await fn();
    check(label, false, 'no lanzó error');
  } catch (e) {
    const msg = (e as Error).message;
    check(label, msg === expected, `"${msg}"`);
  }
}

async function main() {
  const A = await signInTestUser('A');
  const B = await signInTestUser('B');
  const baseline: ProfileSnapshot = await snapshotProfile(A);
  const newPassword = 'Pigxel-Nueva-5678';
  let passwordChanged = false;

  try {
    await resetUserData(A, baseline);
    const auth = createAuthRepository(A.client);
    const settings = createSettingsRepository(A.client);

    // 1. sesión del usuario fijo
    const session = await auth.getSession();
    check('sesión de A', session?.userId === A.userId && session.email === A.email, session?.email);

    // 2. perfil y ajustes por defecto (tras limpiar)
    const profile = await settings.getProfile();
    check('getProfile: pertenece a A', profile.id === A.userId && profile.email === A.email);
    const s0 = await settings.getSettings();
    check(
      'getSettings: valores por defecto',
      s0.currency === 'CRC' &&
        s0.language === 'es' &&
        s0.appearance === 'system' &&
        s0.spendingLimit.enabled === false &&
        s0.spendingLimit.period === 'monthly' &&
        s0.notifications.goals === true &&
        s0.notifications.subscriptions === true,
      JSON.stringify({ c: s0.currency, l: s0.language, a: s0.appearance, lim: s0.spendingLimit }),
    );

    // 3. actualizaciones persistentes
    await settings.updateProfile({ phone: '+506 8888 8888' });
    const p1 = await settings.getProfile();
    check('updateProfile: teléfono persiste', p1.phone === '+506 8888 8888', String(p1.phone));

    await settings.updateSettings({
      currency: 'USD',
      spendingLimit: { enabled: true, amount: 300000, period: 'monthly' },
      notifications: { ...s0.notifications, goals: false, email: false },
    });
    const s1 = await settings.getSettings();
    check(
      'updateSettings: moneda, límite y notificaciones persisten',
      s1.currency === 'USD' &&
        s1.spendingLimit.enabled &&
        s1.spendingLimit.amount === 300000 &&
        s1.notifications.goals === false &&
        s1.notifications.email === false &&
        s1.language === 'es',
      JSON.stringify({ c: s1.currency, lim: s1.spendingLimit }),
    );
    await settings.updateSettings({ spendingLimit: { amount: 150000 } as never });
    const s2 = await settings.getSettings();
    check(
      'parche parcial anidado conserva el resto',
      s2.spendingLimit.amount === 150000 && s2.spendingLimit.enabled === true,
      JSON.stringify(s2.spendingLimit),
    );

    // Categorías por defecto
    await resetUserData(A, baseline);
    const { count, error: catErr } = await A.client
      .from('categories')
      .select('*', { count: 'exact', head: true });
    check('tabla categories: 8 filas por defecto', !catErr && count === 8, `${count}`);

    // 4. signOut / signIn (solo contraseña: el código es una compuerta de la app)
    await auth.signOut();
    check('signOut → getSession es null', (await auth.getSession()) === null);
    const again = await auth.signIn({ email: A.email, password: A.password });
    check('signIn con contraseña correcta', again.userId === A.userId);
    await auth.signOut();
    await expectError(
      'signIn con contraseña incorrecta',
      () => auth.signIn({ email: A.email, password: 'incorrecta-123' }),
      'Correo o contraseña incorrectos',
    );
    await expectError(
      'signUp con correo repetido',
      () =>
        createAuthRepository(newClient()).signUp({
          name: 'Otra',
          email: A.email,
          password: A.password,
        }),
      'Ya existe una cuenta con ese correo',
    );

    // 5. changePassword (y se restaura la contraseña original)
    await auth.signIn({ email: A.email, password: A.password });
    await expectError(
      'changePassword con actual errónea',
      () => auth.changePassword({ currentPassword: 'mala-12345', newPassword }),
      'La contraseña actual es incorrecta',
    );
    await auth.changePassword({ currentPassword: A.password, newPassword });
    passwordChanged = true;
    await auth.signOut();
    const withNew = await auth.signIn({ email: A.email, password: newPassword });
    check('signIn con la contraseña nueva', withNew.userId === A.userId);
    await expectError(
      'la contraseña vieja ya no sirve',
      () => auth.signIn({ email: A.email, password: A.password }),
      'Correo o contraseña incorrectos',
    );
    await auth.changePassword({ currentPassword: newPassword, newPassword: A.password });
    passwordChanged = false;
    await auth.signOut();
    const restored = await auth.signIn({ email: A.email, password: A.password });
    check('contraseña original restaurada', restored.userId === A.userId);

    // onAuthStateChange
    const events: (string | null)[] = [];
    const unsubscribe = auth.onAuthStateChange((s) => events.push(s?.userId ?? null));
    await auth.signOut();
    await new Promise((r) => setTimeout(r, 300));
    unsubscribe();
    check(
      'onAuthStateChange notifica el cierre de sesión',
      events.includes(null),
      `${events.length} eventos`,
    );

    // 7. RLS: B no ve ni toca el perfil/ajustes de A
    const { data: leaked, error: leakErr } = await B.client
      .from('profiles')
      .select('*')
      .eq('id', A.userId);
    check(
      'RLS: B no lee el perfil de A',
      !leakErr && (leaked?.length ?? 1) === 0,
      `${leaked?.length} filas`,
    );
    const { data: leakedSettings } = await B.client
      .from('user_settings')
      .select('*')
      .eq('user_id', A.userId);
    check('RLS: B no lee los ajustes de A', (leakedSettings?.length ?? 1) === 0);
    const { data: edited } = await B.client
      .from('profiles')
      .update({ full_name: 'hack' })
      .eq('id', A.userId)
      .select();
    check('RLS: B no puede editar el perfil de A', (edited?.length ?? 1) === 0);
  } finally {
    if (passwordChanged) {
      // Falló a mitad: devuelve la contraseña original para no dejar al usuario fijo inutilizable.
      const c = newClient();
      const r = createAuthRepository(c);
      await r.signIn({ email: A.email, password: newPassword }).catch(() => undefined);
      await r
        .changePassword({ currentPassword: newPassword, newPassword: A.password })
        .catch(() => undefined);
    }
    const A2 = await signInTestUser('A').catch(() => A);
    await cleanup([A2, B], { A: baseline });
  }

  console.log(
    `\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`} · usuarios de prueba fijos A y B (datos limpiados)`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('💥 Error inesperado:', e);
  process.exit(1);
});
