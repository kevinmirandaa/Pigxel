/**
 * Crea (una sola vez) los dos usuarios de prueba definidos en `.env.test` con el registro normal de Supabase.
 * Uso: npm run test:create-users
 * Si "Confirm email" está ACTIVO, quedan SIN confirmar: confírmalos en Supabase (Authentication › Users) antes de
 * correr las pruebas. Si ya existen, no hace nada. No usa service_role.
 */
import { newClient } from './lib/test-users';

async function main() {
  for (const who of ['A', 'B'] as const) {
    const email = process.env[`TEST_USER_${who}_EMAIL`];
    const password = process.env[`TEST_USER_${who}_PASSWORD`];
    if (!email || !password) {
      console.log(`⏭️  Falta TEST_USER_${who}_EMAIL/PASSWORD en .env.test`);
      continue;
    }
    const client = newClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { data: { full_name: `Usuario de prueba ${who}` } },
    });
    if (error) {
      console.log(`❌ ${who} (${email}): ${error.message}`);
      continue;
    }
    const existed = (data.user?.identities?.length ?? 1) === 0;
    const state = existed
      ? 'ya existía'
      : data.session
        ? 'creado y con sesión (Confirm email apagado)'
        : 'creado SIN confirmar: confírmalo en Supabase › Authentication › Users';
    console.log(`✅ ${who} (${email}): ${state}`);
    await client.auth.signOut();
  }
}

main().catch((e) => {
  console.error('💥', e);
  process.exit(1);
});
