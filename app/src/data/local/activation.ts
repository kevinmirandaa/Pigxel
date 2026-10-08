/** Se llama cada vez que cambia la sesión: abre (o cierra) la base local del usuario. */
import { env } from '@/core/config/env';

import type { AuthSession } from '../models';
import { localContext } from './runtime';
import { refreshSyncInfo } from './sync/service';

export function onSessionChange(session: AuthSession | null): void {
  if (env.dataSource !== 'local') return;
  localContext.activate(session ? { userId: session.userId, email: session.email } : null);
  refreshSyncInfo();
}
