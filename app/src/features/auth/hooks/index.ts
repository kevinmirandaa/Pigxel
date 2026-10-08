import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { getRepositories, type AuthSession, type OtpPurpose } from '@/data';
import { RESEND_SECONDS, countdownEnd, formatCountdown, remainingSeconds } from '@/lib/countdown';
import { useSessionStore } from '@/stores';

/**
 * Inicio de sesión paso 1: comprueba correo + contraseña y envía el código al correo. NO crea sesión en la app:
 * el guard de sesión solo cambia tras verificar el código (`useVerifyOtp`).
 */
export function useRequestLoginCode() {
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      getRepositories().auth.requestLoginCode({ email, password }),
  });
}

/**
 * Registro: con "Confirm email" activo no hay sesión hasta verificar el código; la pantalla navega a la del código.
 * Si el proyecto no exige confirmar (entornos viejos), entra directo.
 */
export function useSignUp() {
  return useMutation({
    mutationFn: (input: { name: string; email: string; password: string }) =>
      getRepositories().auth.signUp(input),
    onSuccess: (result) => {
      if (!result.needsCode) useSessionStore.getState().setSession(result.session);
    },
  });
}

/** Pide el correo/código de recuperación (resetPasswordForEmail). */
export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (email: string) => getRepositories().auth.requestPasswordReset(email),
  });
}

/**
 * Verifica el código. Verificarlo crea una sesión en Supabase, así que se activa el modo "recuperación"
 * ANTES de la llamada (el guard no debe sacar al usuario de las pantallas de auth); si falla, se desactiva.
 */
export function useVerifyResetCode() {
  return useMutation({
    mutationFn: async ({ email, code }: { email: string; code: string }) => {
      const { setRecovering } = useSessionStore.getState();
      setRecovering(true);
      try {
        await getRepositories().auth.verifyResetCode({ email, code });
      } catch (error) {
        setRecovering(false);
        throw error;
      }
    },
  });
}

/**
 * Verifica el código de cualquier propósito. Registro e inicio de sesión devuelven la sesión (la pantalla la
 * activa tras mostrar el éxito); recuperación activa la bandera `recovering` y devuelve `null`.
 */
export function useVerifyOtp() {
  return useMutation({
    mutationFn: async ({
      email,
      code,
      purpose,
    }: {
      email: string;
      code: string;
      purpose: OtpPurpose;
    }): Promise<AuthSession | null> => {
      const { auth } = getRepositories();
      if (purpose === 'recovery') {
        const { setRecovering } = useSessionStore.getState();
        setRecovering(true);
        try {
          await auth.verifyResetCode({ email, code });
        } catch (error) {
          setRecovering(false);
          throw error;
        }
        return null;
      }
      return auth.verifyCode({ email, code, purpose });
    },
  });
}

/** Reenvía el código del propósito indicado. */
export function useResendCode() {
  return useMutation({
    mutationFn: (input: { email: string; purpose: OtpPurpose }) =>
      getRepositories().auth.resendCode(input),
  });
}

/** Cambia la contraseña y cierra la sesión de recuperación: el usuario vuelve a iniciar sesión con la nueva. */
export function useUpdatePassword() {
  return useMutation({
    mutationFn: async (newPassword: string) => {
      const { auth } = getRepositories();
      await auth.updatePassword(newPassword);
      await auth.signOut();
    },
    onSettled: () => useSessionStore.getState().setRecovering(false),
  });
}

/**
 * Cuenta regresiva del reenvío (60 → 0). Se calcula con el reloj (no con ticks), así sobrevive a segundo plano.
 * `restart()` la vuelve a lanzar tras reenviar el código.
 */
export function useResendTimer(seconds: number = RESEND_SECONDS) {
  const [endAt, setEndAt] = useState(() => countdownEnd(Date.now(), seconds));
  const [now, setNow] = useState(() => Date.now());
  const remaining = remainingSeconds(endAt, now);

  useEffect(() => {
    if (remaining === 0) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [remaining]);

  const restart = useCallback(() => {
    const t = Date.now();
    setNow(t);
    setEndAt(countdownEnd(t, seconds));
  }, [seconds]);

  return { remaining, canResend: remaining === 0, label: formatCountdown(remaining), restart };
}
