/// <reference types="node" />
/**
 * Integración REAL del flujo de autenticación (correo + contraseña, sin código) con los MISMOS esquemas y
 * repositorios que usa la UI. Uso: npm run test:auth-flow
 *
 * Con el usuario de prueba fijo A: contraseña incorrecta (sin sesión ni eventos), inicio de sesión correcto, un correo
 * ya registrado no se duplica, y cambio de contraseña desde Ajustes (se restaura la original).
 * El código OTP quedó archivado para el futuro (tag `otp-auth-v1.7.0`, docs/futuro-otp.md).
 */
import { createRepositoriesFromClient } from '../src/data/supabase/factory';
import { signInSchema, signUpSchema } from '../src/features/auth/schemas';
import { requireTestUsers, newClient, signInTestUser } from './lib/test-users';

requireTestUsers(['A']);

let failures = 0;
let step = 0;
const check = (label: string, ok: boolean, detail = '') => {
  step += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? '✅' : '❌'} ${step}. ${label}${detail ? ` → ${detail}` : ''}`);
};
async function expectError(label: string, fn: () => Promise<unknown>, expected?: string | RegExp) {
  try {
    await fn();
    check(label, false, 'no lanzó error');
  } catch (e) {
    const msg = (e as Error).message;
    const ok =
      expected === undefined ||
      (typeof expected === 'string' ? msg === expected : expected.test(msg));
    check(label, ok, `"${msg}"`);
  }
}

let restore: { email: string; current: string; original: string } | null = null;

async function main() {
  const A = await signInTestUser('A');
  const { email, password: original } = A;
  await A.client.auth.signOut();
  const pass2 = 'Cambio5678';

  const client = newClient();
  const { auth } = createRepositoriesFromClient(client);

  // Lo que escribe el usuario pasa por los esquemas de la UI antes de llegar al repositorio.
  const form = signUpSchema.parse({
    name: '  Usuario Flujo ',
    email: ` ${email} `,
    password: 'Clave1234',
    confirmPassword: 'Clave1234',
  });
  check(
    'esquema de registro normaliza nombre y correo',
    form.name === 'Usuario Flujo' && form.email === email,
  );
  check(
    'esquema rechaza contraseña débil y confirmación distinta',
    !signUpSchema.safeParse({ ...form, password: 'abc', confirmPassword: 'abc' }).success &&
      !signUpSchema.safeParse({ ...form, confirmPassword: 'otra' }).success,
  );
  check(
    'esquema de inicio acepta las credenciales',
    signInSchema.safeParse({ email, password: original }).success,
  );

  const events: (string | null)[] = [];
  const unsubscribe = auth.onAuthStateChange((s) => events.push(s?.userId ?? null));

  // 1. Registro: un correo ya registrado no se duplica (no envía correo)
  await expectError(
    'registro con un correo ya existente',
    () => auth.signUp({ name: 'Otro', email, password: original }),
    'Ya existe una cuenta con ese correo',
  );

  // 2. Contraseña incorrecta: error en español, sin sesión y sin eventos de sesión hacia la app
  await expectError(
    'contraseña incorrecta',
    () => auth.signIn({ email, password: 'Incorrecta1' }),
    'Correo o contraseña incorrectos',
  );
  check('sin sesión tras contraseña incorrecta', (await auth.getSession()) === null);
  await new Promise((r) => setTimeout(r, 300));
  // (Supabase emite un evento inicial sin sesión al suscribirse; lo que no debe llegar es una sesión de usuario.)
  check(
    'ninguna sesión de usuario llegó a la app',
    events.every((e) => e === null),
    `${events.length} eventos`,
  );

  // 3. Inicio de sesión correcto: entra directo (sin código)
  const session = await auth.signIn({ email, password: original });
  check(
    'inicio de sesión correcto entra directo',
    session.userId === A.userId && (await auth.getSession()) !== null,
  );

  // 4. Cambio de contraseña desde Ajustes (pide la actual)
  await expectError(
    'cambio con contraseña actual errónea',
    () => auth.changePassword({ currentPassword: 'Mala12345', newPassword: pass2 }),
    'La contraseña actual es incorrecta',
  );
  await auth.changePassword({ currentPassword: original, newPassword: pass2 });
  restore = { email, current: pass2, original };
  await auth.signOut();
  await expectError(
    'la contraseña anterior ya no sirve',
    () => auth.signIn({ email, password: original }),
    'Correo o contraseña incorrectos',
  );
  check(
    'inicio con la contraseña nueva',
    (await auth.signIn({ email, password: pass2 })).userId === A.userId,
  );

  // 5. Se devuelve la contraseña original del usuario fijo.
  await auth.changePassword({ currentPassword: pass2, newPassword: original });
  restore = null;
  await auth.signOut();
  check(
    'contraseña original restaurada',
    (await auth.signIn({ email, password: original })).userId === A.userId,
  );
  await auth.signOut();

  await new Promise((r) => setTimeout(r, 300));
  unsubscribe();
  check(
    'onAuthStateChange notificó inicios y cierres de sesión',
    events.includes(A.userId) && events.includes(null),
    `${events.length} eventos`,
  );

  console.log(`\n${failures === 0 ? '🎉 Todo OK' : `⚠️ ${failures} fallo(s)`} · usuario fijo A`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error('💥 Error inesperado:', e);
  if (restore) {
    // Falló con la contraseña cambiada: devolver la original para no dejar al usuario fijo inutilizable.
    const c = newClient();
    await c.auth.signInWithPassword({ email: restore.email, password: restore.current });
    await c.auth.updateUser({ password: restore.original });
  }
  process.exit(1);
});
