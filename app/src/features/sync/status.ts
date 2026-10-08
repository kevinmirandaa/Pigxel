/** Texto de estado del respaldo (sin React Native). */
export interface SyncStatusInput {
  status: 'idle' | 'syncing' | 'offline' | 'error' | 'no-backup';
  pending: number;
  dead: number;
  lastSyncAt: string | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function relativeTime(iso: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

export function syncSubtitle(s: SyncStatusInput, now: Date = new Date()): string {
  if (s.status === 'syncing') return 'Sincronizando…';
  if (s.status === 'no-backup') return 'Respaldo en la nube pendiente de activar';
  if (s.status === 'error') return 'No se pudo sincronizar. Toca para reintentar';
  if (s.status === 'offline') {
    return s.pending > 0
      ? `Sin conexión · ${plural(s.pending, 'cambio pendiente', 'cambios pendientes')}`
      : 'Sin conexión · tus datos están en este teléfono';
  }
  if (s.dead > 0)
    return `${plural(s.dead, 'cambio no se pudo respaldar', 'cambios no se pudieron respaldar')}`;
  if (s.pending > 0) return plural(s.pending, 'cambio pendiente', 'cambios pendientes');
  return s.lastSyncAt ? `Sincronizado ${relativeTime(s.lastSyncAt, now)}` : 'Todo listo';
}

/** Mensaje al cerrar sesión con cambios que aún no se respaldaron; `null` si no hay nada pendiente. */
export function pendingSignOutWarning(pending: number): string | null {
  if (pending <= 0) return null;
  return `Tienes ${plural(pending, 'cambio', 'cambios')} sin respaldar en la nube. Se quedarán en este teléfono y se subirán cuando vuelvas a iniciar sesión con internet.`;
}
