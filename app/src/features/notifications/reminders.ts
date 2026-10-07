/** Plan de avisos locales de suscripciones (puro; lo programa `native.ts`). Sin React Native. */
import type { Subscription } from '../../data/models';
import { formatCurrency } from '../../lib/formatCurrency';
import { parseLocalDate, toLocalDateString } from '../../lib/planPeriod';
import { PLAN_LABEL } from '../subscriptions/labels';

export const REMINDER_HOUR = 9;
/** iOS conserva como máximo 64 avisos locales pendientes: dejamos margen. */
export const MAX_REMINDERS = 50;

export interface Reminder {
  identifier: string;
  at: Date;
  title: string;
  body: string;
}

export const reminderIdentifier = (subscriptionId: string): string => `sub-${subscriptionId}`;

/** 9:00 (hora local) del día de cobro, o null si esa hora ya pasó. */
export function reminderAt(subscription: Subscription, now: Date): Date | null {
  const day = parseLocalDate(toLocalDateString(new Date(subscription.nextChargeAt)));
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), REMINDER_HOUR, 0, 0);
  return at.getTime() > now.getTime() ? at : null;
}

/** Avisos a programar: solo suscripciones ACTIVAS con 9:00 futuro, ordenados por fecha y limitados. */
export function buildReminders(subscriptions: readonly Subscription[], now: Date): Reminder[] {
  const list: Reminder[] = [];
  for (const s of subscriptions) {
    if (s.status !== 'active') continue;
    const at = reminderAt(s, now);
    if (!at) continue;
    list.push({
      identifier: reminderIdentifier(s.id),
      at,
      title: `Hoy se cobra «${s.name}»`,
      body: `${formatCurrency(s.cost)} · ${PLAN_LABEL[s.plan]}. Ábrela en Pigxel para pagarla.`,
    });
  }
  return list.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_REMINDERS);
}
