import { create } from 'zustand';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'no-backup';

export interface SyncInfo {
  status: SyncStatus;
  /** ¿Ya se descargaron los datos de la nube en este teléfono (o no hay nube)? Sin esto no se muestra la app. */
  ready: boolean;
  /** Cambios locales esperando subir. */
  pending: number;
  /** Cambios que el servidor rechazó (apartados). */
  dead: number;
  lastSyncAt: string | null;
  error: string | null;
}

export const initialSyncInfo: SyncInfo = {
  status: 'idle',
  ready: false,
  pending: 0,
  dead: 0,
  lastSyncAt: null,
  error: null,
};

export const useSyncStore = create<SyncInfo>(() => initialSyncInfo);
