import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { env } from '@/core/config/env';
import { localContext } from '@/data/local/runtime';
import {
  refreshSyncInfo,
  scheduleSync,
  setDataChangedHandler,
  syncNow,
} from '@/data/local/sync/service';
import { useSessionStore } from '@/stores';

const INTERVAL_MS = 3 * 60 * 1000;

/**
 * Mantiene los datos locales respaldados: sincroniza al iniciar sesión, al volver a la app, al recuperar la
 * conexión, cada pocos minutos y poco después de cada cambio. Nunca bloquea la interfaz.
 */
export function SyncProvider() {
  const queryClient = useQueryClient();
  const userId = useSessionStore((s) => s.session?.userId);

  useEffect(() => {
    if (env.dataSource !== 'local' || !userId) return;
    setDataChangedHandler(() => void queryClient.invalidateQueries());
    localContext.setWriteHook(scheduleSync);
    refreshSyncInfo();
    void syncNow();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncNow();
    });
    const net = NetInfo.addEventListener((state) => {
      if (state.isConnected) void syncNow();
    });
    const interval = setInterval(() => void syncNow(), INTERVAL_MS);
    return () => {
      app.remove();
      net();
      clearInterval(interval);
      setDataChangedHandler(null);
      localContext.setWriteHook(null);
    };
  }, [userId, queryClient]);

  return null;
}
