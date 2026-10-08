/** Servicio de sincronización (React Native): conecta el motor con el teléfono, la red y la interfaz. */
import NetInfo from '@react-native-community/netinfo';

import { getSupabase } from '../../supabase/client';
import { ensureDefaults } from '../context';
import { localContext } from '../runtime';
import { deadCount, getMeta, isInitialized, pendingCount, runSync } from './engine';
import { createSupabaseRemote } from './supabaseRemote';
import { initialSyncInfo, useSyncStore } from './store';

/** Sincronización en curso (una por usuario: si cambia la sesión mientras sincroniza, la nueva espera su turno). */
let inFlight: { userId: string; promise: Promise<void> } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let onDataChanged: (() => void) | null = null;

export function setDataChangedHandler(fn: (() => void) | null): void {
  onDataChanged = fn;
}

/** Relee de la base local lo que muestra la interfaz (pendientes, última sincronización, ¿listo?). */
export function refreshSyncInfo(): void {
  const active = localContext.getActive();
  if (!active) {
    useSyncStore.setState(initialSyncInfo);
    return;
  }
  useSyncStore.setState({
    ready: isInitialized(active.db),
    pending: pendingCount(active.db),
    dead: deadCount(active.db),
    lastSyncAt: getMeta(active.db, 'last_sync_at'),
  });
}

export function syncNow(): Promise<void> {
  const active = localContext.getActive();
  if (!active) return Promise.resolve();
  if (inFlight?.userId === active.userId) return inFlight.promise;
  const previous = inFlight?.promise ?? Promise.resolve();
  const entry: { userId: string; promise: Promise<void> } = {
    userId: active.userId,
    promise: Promise.resolve(),
  };
  entry.promise = (async () => {
    await previous.catch(() => undefined);
    // La sesión pudo cambiar mientras esperaba: no se sincroniza una base que ya no es la activa.
    if (localContext.getActive() !== active) return;
    useSyncStore.setState({ status: 'syncing', error: null });
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        if (localContext.getActive() === active) useSyncStore.setState({ status: 'offline' });
        return;
      }
      const result = await runSync(active.db, createSupabaseRemote(getSupabase()), active.userId);
      if (localContext.getActive() !== active) return; // cerró sesión durante la sincronización
      if (isInitialized(active.db)) ensureDefaults(active.db, active);
      useSyncStore.setState({
        status: result.status === 'ok' ? 'idle' : result.status,
        error: result.error ?? null,
      });
      refreshSyncInfo();
      if (result.pulled > 0) onDataChanged?.();
    } catch (e) {
      if (localContext.getActive() === active) {
        useSyncStore.setState({
          status: 'error',
          error: e instanceof Error ? e.message : String(e),
        });
      }
    } finally {
      if (inFlight === entry) inFlight = null;
    }
  })();
  inFlight = entry;
  return entry.promise;
}

/** Tras cada escritura local: actualiza pendientes y sube pronto (con espera para agrupar cambios). */
export function scheduleSync(): void {
  refreshSyncInfo();
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, 1500);
}
