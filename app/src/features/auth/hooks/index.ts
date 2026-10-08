import { useMutation } from '@tanstack/react-query';

import { getRepositories } from '@/data';
import { useSessionStore } from '@/stores';

/** Inicio de sesión: correo + contraseña, sin código. Si es correcto, la app entra directo. */
export function useSignIn() {
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      getRepositories().auth.signIn({ email, password }),
    onSuccess: (session) => useSessionStore.getState().setSession(session),
  });
}

/** Registro: crea la cuenta y entra directo (requiere "Confirm email" apagado en Supabase). */
export function useSignUp() {
  return useMutation({
    mutationFn: (input: { name: string; email: string; password: string }) =>
      getRepositories().auth.signUp(input),
    onSuccess: (session) => useSessionStore.getState().setSession(session),
  });
}
