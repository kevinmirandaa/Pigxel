import { selectIsAuthenticated, useSessionStore } from '@/stores/session';

import { useNotificationSync } from './hooks';

function Sync() {
  useNotificationSync();
  return null;
}

/** Mantiene los avisos locales al día (solo con sesión). Va dentro del QueryClientProvider. */
export function NotificationSync() {
  const authenticated = useSessionStore(selectIsAuthenticated);
  return authenticated ? <Sync /> : null;
}
