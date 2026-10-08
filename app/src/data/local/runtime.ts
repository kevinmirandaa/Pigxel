/** Cableado de los datos locales en la app (expo-sqlite + Supabase solo para cuenta y respaldo). */
import {
  FriendlyError,
  isFunctionUnavailable,
  DELETE_ACCOUNT_UNAVAILABLE,
  toFriendlyError,
} from '../supabase/errors';
import type { Repositories } from '../repositories';
import { getSupabase, readStoredSession } from '../supabase/client';
import { createAuthRepository } from '../supabase/repositories/auth';
import { createLocalContext } from './context';
import { deleteExpoDatabase, openExpoDriver } from './expoDriver';

const dbFile = (userId: string) => `pigxel-${userId}.db`;

export const localContext = createLocalContext({
  openDb: (userId) => openExpoDriver(dbFile(userId)),
  deleteDbFile: (userId) => deleteExpoDatabase(dbFile(userId)),
  changeEmail: async (email) => {
    const { error } = await getSupabase().auth.updateUser({ email });
    if (error) throw toFriendlyError(error);
  },
  deleteRemoteAccount: async () => {
    const client = getSupabase();
    const { error } = await client.functions.invoke('delete-account');
    if (error) {
      if (isFunctionUnavailable(error)) throw new FriendlyError(DELETE_ACCOUNT_UNAVAILABLE);
      throw toFriendlyError(error);
    }
    await client.auth.signOut();
  },
});

/** Auth real (Supabase) + datos locales del usuario activo. */
export function createLocalRuntimeRepositories(): Repositories {
  return {
    auth: createAuthRepository(getSupabase(), { readStoredSession }),
    ...localContext.proxy(),
  };
}
