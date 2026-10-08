import type { Session } from '@supabase/supabase-js';

import type { AuthSession } from '../../models';
import type { AuthRepository } from '../../repositories';
import { FriendlyError, toFriendlyAuthError } from '../errors';
import type { PigxelClient } from '../types';

function toAuthSession(session: Session | null): AuthSession | null {
  if (!session?.user) return null;
  return { userId: session.user.id, email: session.user.email ?? '' };
}

export interface AuthRepositoryOptions {
  /**
   * Sesión guardada en el teléfono, leída SIN red. Sin internet y con el token vencido Supabase no puede
   * refrescarlo y devuelve "sin sesión"; la app (que guarda sus datos en el teléfono) debe seguir abierta.
   */
  readStoredSession?: () => Promise<AuthSession | null>;
}

export function createAuthRepository(
  client: PigxelClient,
  options: AuthRepositoryOptions = {},
): AuthRepository {
  const auth = client.auth;
  return {
    async getSession() {
      const { data, error } = await auth.getSession();
      const session = toAuthSession(data.session);
      if (session) return session;
      // Sin internet (o sin sesión): se usa la guardada en el teléfono, si hay.
      const stored = await options.readStoredSession?.().catch(() => null);
      if (stored) return stored;
      if (error) throw toFriendlyAuthError(error);
      return null;
    },

    async signUp({ name, email, password }) {
      const { data, error } = await auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim() } },
      });
      if (error) throw toFriendlyAuthError(error);
      const session = toAuthSession(data.session);
      if (session) return session;
      // Sin sesión: o el correo ya existe (con "Confirm email" activo no da error) o el proyecto exige confirmar el correo.
      if (data.user && (data.user.identities?.length ?? 1) === 0) {
        throw new FriendlyError('Ya existe una cuenta con ese correo');
      }
      throw new FriendlyError(
        'Tu cuenta se creó, pero hace falta confirmar el correo. Avisa al administrador.',
      );
    },

    async signIn({ email, password }) {
      const { data, error } = await auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw toFriendlyAuthError(error);
      const session = toAuthSession(data.session);
      if (!session) throw toFriendlyAuthError(null);
      return session;
    },

    async signOut() {
      const { error } = await auth.signOut();
      if (error) throw toFriendlyAuthError(error);
    },

    async changePassword({ currentPassword, newPassword }) {
      const { data: sessionData, error: sessionError } = await auth.getSession();
      if (sessionError) throw toFriendlyAuthError(sessionError);
      const email = sessionData.session?.user.email;
      if (!email) throw new FriendlyError('Tu sesión expiró, inicia sesión de nuevo');

      // Verifica la contraseña actual re-autenticando con ella.
      const { error: verifyError } = await auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (verifyError) {
        if (verifyError.code === 'invalid_credentials') {
          throw new FriendlyError('La contraseña actual es incorrecta');
        }
        throw toFriendlyAuthError(verifyError);
      }

      const { error } = await auth.updateUser({ password: newPassword });
      if (error) throw toFriendlyAuthError(error);
    },

    onAuthStateChange(listener) {
      // Callback síncrono (Supabase desaconseja trabajo async dentro de él).
      const { data } = auth.onAuthStateChange((event, session) => {
        const mapped = toAuthSession(session);
        if (!mapped && event === 'INITIAL_SESSION' && options.readStoredSession) {
          // Arranque sin internet con el token vencido: no es un cierre de sesión.
          void options.readStoredSession().then(
            (stored) => listener(stored),
            () => listener(null),
          );
          return;
        }
        listener(mapped);
      });
      return () => data.subscription.unsubscribe();
    },
  };
}
