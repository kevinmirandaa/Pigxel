/** Servicio de sincronización (React Native): conecta el motor con el teléfono, la red y la interfaz. */
import NetInfo from '@react-native-community/netinfo';

import { getSupabase } from '../../supabase/client';
import { ensureDefaults } from '../context';
import { localContext } from '../runtime';
import { deadCount, getMeta, isInitialized, pendingCount, runSync } from './engine';
import { createSupabaseRemote } from './supabaseRemote';
import { initialSyncInfo, useSyncStore } from './store';

let inFlight: Promise<void> | null = null;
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
  if (inFlight) return inFlight;
  const active = localContext.getActive();
  if (!active) return Promise.resolve();
  inFlight = (async () => {
    useSyncStore.setState({ status: 'syncing', error: null });
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        useSyncStore.setState({ status: 'offline' });
        return;
      }
      const result = await runSync(active.db, createSupabaseRemote(getSupabase()), active.userId);
      if (isInitialized(active.db)) ensureDefaults(active.db, active);
      useSyncStore.setState({
        status: result.status === 'ok' ? 'idle' : result.status,
        error: result.error ?? null,
      });
      refreshSyncInfo();
      if (result.pulled > 0) onDataChanged?.();
    } catch (e) {
      useSyncStore.setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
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
