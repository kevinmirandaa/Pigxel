import { useEffect } from 'react';

import { usePreferencesStore } from '@/stores/preferences';
import { selectIsAuthenticated, useSessionStore } from '@/stores/session';

import { useSettings } from './hooks';

function Sync() {
  const { data } = useSettings();
  const setAppearance = usePreferencesStore((s) => s.setAppearance);
  const appearance = data?.appearance;
  useEffect(() => {
    if (appearance) setAppearance(appearance);
  }, [appearance, setAppearance]);
  return null;
}

/**
 * Lleva la apariencia guardada en los ajustes de la cuenta al tema de la app (solo con sesión). El respaldo local
 * (`usePreferencesStore`) hace que el tema correcto se vea desde el primer fotograma, antes de que carguen los ajustes.
 * Va dentro del QueryClientProvider.
 */
export function AppearanceSync() {
  const authenticated = useSessionStore(selectIsAuthenticated);
  return authenticated ? <Sync /> : null;
}
