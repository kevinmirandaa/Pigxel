import { useQueryClient } from '@tanstack/react-query';

import { getRepositories } from '@/data';
import { useSessionStore } from '@/stores';

/** Cierra la sesión y limpia la memoria (los datos locales del usuario se conservan en el teléfono). */
export function useCloseSession() {
  const queryClient = useQueryClient();
  return async () => {
    try {
      await getRepositories().auth.signOut();
    } finally {
      useSessionStore.getState().setSession(null);
      queryClient.clear();
    }
  };
}
