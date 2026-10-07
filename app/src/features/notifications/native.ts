/**
 * Avisos LOCALES (expo-notifications). No hay push remoto: no funciona en Expo Go. Todo está envuelto en
 * try/catch: si algo no está disponible en el entorno, la app sigue funcionando (la bandeja interna no depende de esto).
 */
import * as Notifications from 'expo-notifications';

import type { Subscription } from '../../data/models';
import { buildReminders, reminderIdentifier } from './reminders';
import { goalNotificationText, type GoalThreshold } from './thresholds';

export type PermissionResult = 'granted' | 'denied';

let handlerSet = false;
/** Muestra los avisos también con la app abierta. Se llama una vez al iniciar. */
export function setupNotificationHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Entorno sin notificaciones.
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Pide permiso (solo la primera vez que el usuario enciende un interruptor). */
export async function requestNotificationPermission(): Promise<PermissionResult> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (!current.canAskAgain) return 'denied';
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

const isSubscriptionReminder = (id: string): boolean => id.startsWith(reminderIdentifier(''));

/**
 * Reprograma los avisos de suscripciones: cancela los anteriores y programa los de las activas a las 9:00 del
 * día de cobro. Con `enabled` en false (interruptor apagado o sin permiso) solo cancela.
 */
export async function syncSubscriptionReminders(
  subscriptions: readonly Subscription[],
  enabled: boolean,
  now: Date = new Date(),
): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => isSubscriptionReminder(n.identifier))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
    if (!enabled || !(await hasNotificationPermission())) return;
    for (const r of buildReminders(subscriptions, now)) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.identifier,
        content: { title: r.title, body: r.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
      });
    }
  } catch {
    // No disponible: la bandeja interna sigue avisando dentro de la app.
  }
}

/** Cancela todos los avisos de suscripciones (p. ej. al cerrar sesión). */
export async function cancelAllReminders(): Promise<void> {
  await syncSubscriptionReminders([], false);
}

/** Aviso inmediato al cruzar un umbral de un objetivo (si hay permiso). */
export async function notifyGoalThreshold(
  goalName: string,
  threshold: GoalThreshold,
): Promise<void> {
  try {
    if (!(await hasNotificationPermission())) return;
    const { title, body } = goalNotificationText(goalName, threshold);
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
  } catch {
    // Ver arriba.
  }
}
