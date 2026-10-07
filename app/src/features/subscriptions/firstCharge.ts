/** Primer cobro elegible al crear una suscripción (sin React Native). */
import type { SubscriptionPlan } from '../../data/models';
import { addPlanPeriod, toLocalDateString } from '../../lib/planPeriod';

export type FirstChargeChoice = 'plan' | 'today' | 'tomorrow';

export const FIRST_CHARGE_OPTIONS = [
  { value: 'plan', label: 'Según plan' },
  { value: 'today', label: 'Hoy' },
  { value: 'tomorrow', label: 'Mañana' },
] as const;

/** "AAAA-MM-DD" del primer cobro: hoy, mañana o hoy + un periodo del plan. */
export function firstChargeDate(
  choice: FirstChargeChoice,
  plan: SubscriptionPlan,
  now: Date = new Date(),
): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (choice === 'today') return toLocalDateString(day);
  if (choice === 'tomorrow')
    return toLocalDateString(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1));
  return toLocalDateString(addPlanPeriod(day, plan));
}
