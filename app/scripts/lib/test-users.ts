/**
 * Usuarios de prueba FIJOS para las pruebas de integración (v1.7.0).
 *
 * Con "Confirm email" activo ya no sirve crear usuarios al vuelo (quedan sin confirmar). Las pruebas usan DOS
 * usuarios ya confirmados (A y B) definidos en `app/.env.test` (ignorado por git; ver `.env.test.example`):
 *   TEST_USER_A_EMAIL / TEST_USER_A_PASSWORD   ·   TEST_USER_B_EMAIL / TEST_USER_B_PASSWORD
 * Inician con `signInWithPassword` (la compuerta del código es de la app, no del repositorio de datos), limpian
 * sus datos al empezar y al terminar, y NO crean usuarios nuevos. Si falta `.env.test`, avisan y salen sin fallar.
 */
import { createClient } from '@supabase/supabase-js';

import type { Database } from '../../src/data/supabase/database.types';
import { createRepositoriesFromClient } from '../../src/data/supabase/factory';
import type { PigxelClient } from '../../src/data/supabase/types';
import type { Repositories } from '../../src/data/repositories';

export type Who = 'A' | 'B';

export interface TestUser {
  who: Who;
  email: string;
  password: string;
  userId: string;
  client: PigxelClient;
  repos: Repositories;
}

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;

export const newClient = (): PigxelClient =>
  createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

function credentials(who: Who): { email: string; password: string } | null {
  const email = process.env[`TEST_USER_${who}_EMAIL`];
  const password = process.env[`TEST_USER_${who}_PASSWORD`];
  return email && password ? { email, password } : null;
}

/**
 * Comprueba que hay Supabase y los usuarios pedidos. Si falta algo, lo explica y SALE SIN FALLAR (código 0), para
 * no romper el resto de las pruebas en equipos sin `.env.test`.
 */
export function requireTestUsers(needed: Who[] = ['A']): void {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Falta EXPO_PUBLIC_SUPABASE_URL / ANON_KEY en .env');
  }
  const missing = needed.filter((w) => !credentials(w));
  if (missing.length > 0) {
    console.log(
      `⏭️  Se omite: faltan usuarios de prueba (${missing.join(', ')}). Crea y confirma dos usuarios en Supabase ` +
        'y rellena app/.env.test (ver app/.env.test.example).',
    );
    process.exit(0);
  }
}

/** Inicia sesión con el usuario fijo y devuelve su cliente y repositorios reales. */
export async function signInTestUser(who: Who): Promise<TestUser> {
  const c = credentials(who);
  if (!c) throw new Error(`Falta TEST_USER_${who}_EMAIL/PASSWORD en .env.test`);
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword(c);
  if (error || !data.user) {
    throw new Error(
      `No se pudo iniciar sesión con el usuario de prueba ${who} (${c.email}): ${error?.message ?? 'sin usuario'}. ` +
        '¿Está confirmado y la contraseña es correcta?',
    );
  }
  return {
    who,
    ...c,
    userId: data.user.id,
    client,
    repos: createRepositoriesFromClient(client),
  };
}

const DEFAULT_CATEGORIES: [string, string][] = [
  ['Alimentación', '☕'],
  ['Transporte', '🚗'],
  ['Entretenimiento', '🎬'],
  ['Compras', '🛒'],
  ['Salud', '🩺'],
  ['Educación', '🎓'],
  ['Hogar', '🏠'],
  ['Otros', '📦'],
];

export interface ProfileSnapshot {
  full_name: string;
  username: string;
  phone: string | null;
}

/** Guarda el perfil actual para restaurarlo al terminar (algunas pruebas lo cambian). */
export async function snapshotProfile(user: TestUser): Promise<ProfileSnapshot> {
  const { data, error } = await user.client
    .from('profiles')
    .select('full_name, username, phone')
    .eq('id', user.userId)
    .single();
  if (error || !data) throw new Error(`No se pudo leer el perfil de ${user.email}`);
  return data;
}

/**
 * Deja al usuario como recién creado: borra movimientos, cuentas, suscripciones y objetivos; restaura las 8
 * categorías por defecto y los ajustes por defecto; y restaura el perfil si se pasó una instantánea.
 */
export async function resetUserData(user: TestUser, profile?: ProfileSnapshot): Promise<void> {
  const { client, userId } = user;
  const anyRow = '00000000-0000-0000-0000-000000000000';
  const wipe = async (
    table: 'transactions' | 'accounts' | 'subscriptions' | 'goals' | 'categories',
  ) => {
    const { error } = await client.from(table).delete().neq('id', anyRow);
    if (error) throw new Error(`Limpieza de ${table}: ${error.message}`);
  };
  await wipe('transactions');
  await wipe('accounts');
  await wipe('subscriptions');
  await wipe('goals');
  await wipe('categories');
  const { error: catError } = await client
    .from('categories')
    .insert(DEFAULT_CATEGORIES.map(([name, icon]) => ({ name, icon })));
  if (catError) throw new Error(`Categorías por defecto: ${catError.message}`);
  const { error: settingsError } = await client
    .from('user_settings')
    .update({
      currency: 'CRC',
      language: 'es',
      appearance: 'system',
      limit_enabled: false,
      limit_amount: 0,
      limit_period: 'monthly',
      notify_subscriptions: true,
      notify_goals: true,
      notify_limit: true,
      notify_activity: false,
      notify_news: true,
      notify_email: true,
    })
    .eq('user_id', userId);
  if (settingsError) throw new Error(`Ajustes por defecto: ${settingsError.message}`);
  if (profile) {
    const { error } = await client.from('profiles').update(profile).eq('id', userId);
    if (error) throw new Error(`Restaurar perfil: ${error.message}`);
  }
}

/** Limpia al terminar (en `finally`) sin tapar el error original de la prueba. */
export async function cleanup(
  users: TestUser[],
  profiles: Partial<Record<Who, ProfileSnapshot>> = {},
) {
  for (const u of users) {
    try {
      await resetUserData(u, profiles[u.who]);
      await u.client.auth.signOut();
    } catch (e) {
      console.warn(`⚠️  No se pudo limpiar a ${u.email}: ${(e as Error).message}`);
    }
  }
}

let pending: { users: TestUser[]; profiles: Partial<Record<Who, ProfileSnapshot>> } | null = null;

/** Registra a quién limpiar al terminar o si la prueba falla a la mitad (ver `runCleanup`). */
export function registerCleanup(
  users: TestUser[],
  profiles: Partial<Record<Who, ProfileSnapshot>> = {},
): void {
  pending = { users, profiles };
}

/** Limpia lo registrado (una sola vez). Llamarla al final y en el `catch` principal. */
export async function runCleanup(): Promise<void> {
  if (!pending) return;
  const { users, profiles } = pending;
  pending = null;
  await cleanup(users, profiles);
}
