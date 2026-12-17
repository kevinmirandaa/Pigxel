/** Cableado de los datos locales en la app (expo-sqlite + expo-crypto). Nada sale del teléfono. */
import type { Repositories } from '../repositories';
import { createLocalAuth, type LocalAuth } from './auth';
import { createLocalContext, type LocalContext } from './context';
import { deleteExpoDatabase, openExpoDriver } from './expoDriver';
import { expoPasswordHasher } from './passwordHasher';
import { AUTH_MIGRATIONS, migrate } from './schema';

const dbFile = (userId: string) => `pigxel-local-${userId}.db`;

let auth: LocalAuth | null = null;

/** Base de identidad: se abre la primera vez que se usa. */
function getAuth(): LocalAuth {
  if (!auth) {
    const db = openExpoDriver('pigxel-auth.db');
    migrate(db, AUTH_MIGRATIONS);
    auth = createLocalAuth(db, expoPasswordHasher);
  }
  return auth;
}

export const localContext: LocalContext = createLocalContext({
  openDb: (userId) => openExpoDriver(dbFile(userId)),
  deleteDbFile: (userId) => deleteExpoDatabase(dbFile(userId)),
  userName: (userId) => getAuth().userName(userId),
  changeEmail: (userId, email) => getAuth().changeEmail(userId, email),
  deleteUser: (userId) => getAuth().deleteUser(userId),
});

export function createLocalRuntimeRepositories(): Repositories {
  return { auth: getAuth(), ...localContext.proxy() };
}
