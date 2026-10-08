import type { Session } from '@supabase/supabase-js';

import type { AuthSession } from '../../models';
import type { AuthRepository } from '../../repositories';
import { FriendlyError, toFriendlyAuthError, toFriendlyOtpError } from '../errors';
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
  /** `true` mientras se comprueba la contraseña del inicio de sesión: los eventos de sesión se silencian. */
  let gate = false;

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
      if (session) return { needsCode: false, session };
      // Con "Confirm email" activo, un correo ya registrado no da error: devuelve un usuario sin identidades.
      if (data.user && (data.user.identities?.length ?? 1) === 0) {
        throw new FriendlyError('Ya existe una cuenta con ese correo');
      }
      return { needsCode: true };
    },

    async signIn({ email, password }) {
      const { data, error } = await auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw toFriendlyAuthError(error);
      const session = toAuthSession(data.session);
      if (!session) throw toFriendlyAuthError(null);
      return session;
    },

    async requestLoginCode({ email, password }) {
      const address = email.trim();
      // Mientras se comprueba la contraseña, los eventos de sesión NO llegan a la app: la sesión que crea
      // `signInWithPassword` se descarta enseguida y la app solo entra tras verificar el código.
      gate = true;
      try {
        const { error } = await auth.signInWithPassword({ email: address, password });
        if (error) {
          if (error.code === 'email_not_confirmed') {
            // La cuenta nunca confirmó su correo: se reenvía el código de confirmación en lugar del de acceso.
            const resend = await auth.resend({ type: 'signup', email: address });
            if (resend.error) throw toFriendlyOtpError(resend.error);
            return 'signup';
          }
          throw toFriendlyAuthError(error);
        }
        await auth.signOut({ scope: 'local' });
      } finally {
        gate = false;
      }
      const { error } = await auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: false },
      });
      if (error) throw toFriendlyOtpError(error);
      return 'login';
    },

    async verifyCode({ email, code, purpose }) {
      const { data, error } = await auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: purpose === 'signup' ? 'signup' : 'email',
      });
      if (error) throw toFriendlyOtpError(error);
      const session = toAuthSession(data.session);
      if (!session) throw toFriendlyOtpError(null);
      return session;
    },

    async resendCode({ email, purpose }) {
      const address = email.trim();
      const { error } =
        purpose === 'signup'
          ? await auth.resend({ type: 'signup', email: address })
          : purpose === 'login'
            ? await auth.signInWithOtp({ email: address, options: { shouldCreateUser: false } })
            : await auth.resetPasswordForEmail(address);
      if (error) throw toFriendlyOtpError(error);
    },

    async signOut() {
      const { error } = await auth.signOut();
      if (error) throw toFriendlyAuthError(error);
    },

    /**
     * Recuperación de contraseña (3 pasos). Requiere la plantilla "Reset password" con {{ .Token }} (código de 6
     * dígitos en lugar del enlace) y SMTP propio; ver docs/cambios-v1.7.0.md.
     */
    async requestPasswordReset(email) {
      const { error } = await auth.resetPasswordForEmail(email.trim());
      if (error) throw toFriendlyAuthError(error);
    },

    async verifyResetCode({ email, code }) {
      const { error } = await auth.verifyOtp({
        email: email.trim(),
        token: code,
        type: 'recovery',
      });
      if (error) throw toFriendlyOtpError(error);
    },

    async updatePassword(newPassword) {
      const { error } = await auth.updateUser({ password: newPassword });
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
        if (gate) return;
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
