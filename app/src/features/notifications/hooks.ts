import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { getRepositories } from '@/data';

import { invalidateFinancialQueries } from '../invalidate';
import { useGoals } from '../goals/hooks';
import { SUBSCRIPTIONS_KEY } from '../subscriptions/queryKeys';
import { useSubscriptions } from '../subscriptions/hooks';
import { useSettings } from '../settings/hooks';
import { selectIsAuthenticated, useSessionStore } from '@/stores/session';

import { buildInbox, type InboxItem } from './inbox';
import {
  cancelAllReminders,
  notifyGoalThreshold,
  setupNotificationHandler,
  syncSubscriptionReminders,
} from './native';
import {
  EMPTY_STATE,
  loadNotifState,
  saveNotifState,
  withThreshold,
  type NotifState,
} from './state';
import { goalPercent, newlyCrossed } from './thresholds';

const stateKey = (userId: string) => ['notif-state', userId] as const;

function useUserId(): string | null {
  return useSessionStore((s) => s.session?.userId ?? null);
}

/** Registro local de umbrales avisados/vistos del usuario actual. */
export function useNotifState() {
  const userId = useUserId();
  return useQuery({
    queryKey: stateKey(userId ?? 'anon'),
    queryFn: () => (userId ? loadNotifState(userId) : Promise.resolve(EMPTY_STATE)),
    enabled: userId !== null,
    staleTime: Infinity,
  });
}

/** Actualiza el registro (caché + almacenamiento local). */
export async function updateNotifState(
  queryClient: QueryClient,
  userId: string,
  change: (state: NotifState) => NotifState,
): Promise<NotifState> {
  const current =
    queryClient.getQueryData<NotifState>(stateKey(userId)) ?? (await loadNotifState(userId));
  const next = change(current);
  queryClient.setQueryData(stateKey(userId), next);
  await saveNotifState(userId, next);
  return next;
}

/** "Hoy" que se renueva al volver a la app (para que la bandeja cruce la medianoche sin reiniciar). */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') setToday(new Date());
    });
    return () => sub.remove();
  }, []);
  return today;
}

/** Bandeja: suscripciones que vencen hoy o vencidas y umbrales de objetivos aún no vistos. */
export function useInbox(): { items: InboxItem[]; isLoading: boolean } {
  const subscriptions = useSubscriptions();
  const goals = useGoals();
  const settings = useSettings();
  const state = useNotifState();
  const today = useToday();
  const prefs = settings.data?.notifications;
  const items = useMemo(
    () =>
      prefs
        ? buildInbox({
            subscriptions: subscriptions.data ?? [],
            goals: goals.data ?? [],
            prefs,
            seen: state.data?.seen ?? {},
            today,
          })
        : [],
    [subscriptions.data, goals.data, prefs, state.data, today],
  );
  return { items, isLoading: subscriptions.isPending || goals.isPending || settings.isPending };
}

/** Marca como vistos los umbrales de objetivos que muestra la bandeja. */
export function useMarkInboxSeen() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useCallback(
    async (items: readonly InboxItem[]) => {
      if (!userId) return;
      const goals = items.flatMap((i) => (i.kind === 'goal' ? [i] : []));
      if (goals.length === 0) return;
      await updateNotifState(queryClient, userId, (s) => ({
        ...s,
        seen: goals.reduce((seen, g) => withThreshold(seen, g.goal.id, g.threshold), s.seen),
      }));
    },
    [queryClient, userId],
  );
}

/** Registra un umbral como avisado (evita repetir el aviso local). */
export function useRecordAnnounced() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useCallback(
    async (goalId: string, threshold: number) => {
      if (!userId) return;
      await updateNotifState(queryClient, userId, (s) => ({
        ...s,
        announced: withThreshold(s.announced, goalId, threshold),
      }));
    },
    [queryClient, userId],
  );
}

/** Último umbral avisado de un objetivo (para decidir si el aviso es nuevo). */
export async function announcedThreshold(
  queryClient: QueryClient,
  userId: string,
  goalId: string,
): Promise<number | undefined> {
  const state =
    queryClient.getQueryData<NotifState>(stateKey(userId)) ?? (await loadNotifState(userId));
  return state.announced[goalId];
}

/**
 * Abonar a un objetivo (registro manual, no mueve dinero de cuentas). Tras abonar refresca las consultas y, si el
 * abono cruzó un umbral (50/75/90/100 %) que aún no se avisó, dispara el aviso local y lo registra.
 */
export function useContributeToGoal() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  const settings = useSettings();
  const wantsGoalAlerts = settings.data?.notifications.goals ?? false;
  return useMutation({
    mutationFn: async ({
      goalId,
      amount,
      previousPercent,
    }: {
      goalId: string;
      amount: number;
      previousPercent: number;
    }) => ({
      goal: await getRepositories().goals.contribute(goalId, amount),
      previousPercent,
    }),
    onSuccess: async ({ goal, previousPercent }) => {
      await invalidateFinancialQueries(queryClient);
      if (!userId || !wantsGoalAlerts) return;
      const announced = await announcedThreshold(queryClient, userId, goal.id);
      const crossed = newlyCrossed(goalPercent(goal), announced, previousPercent);
      if (crossed === null) return;
      await updateNotifState(queryClient, userId, (s) => ({
        ...s,
        announced: withThreshold(s.announced, goal.id, crossed),
      }));
      await notifyGoalThreshold(goal.name, crossed);
    },
  });
}

/**
 * Mantiene los avisos locales de suscripciones al día: reprograma al abrir la app, al volver a ella y cada vez
 * que cambian las suscripciones o el interruptor; cancela todo al cerrar sesión.
 */
export function useNotificationSync(): void {
  const authenticated = useSessionStore(selectIsAuthenticated);
  const queryClient = useQueryClient();
  const subscriptions = useSubscriptions();
  const settings = useSettings();
  const enabled = settings.data?.notifications.subscriptions ?? false;
  const list = subscriptions.data;

  useEffect(() => {
    setupNotificationHandler();
  }, []);
  useEffect(() => {
    if (!authenticated) void cancelAllReminders();
  }, [authenticated]);
  useEffect(() => {
    if (list) void syncSubscriptionReminders(list, enabled);
  }, [list, enabled]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && authenticated)
        void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
    });
    return () => sub.remove();
  }, [authenticated, queryClient]);
}
