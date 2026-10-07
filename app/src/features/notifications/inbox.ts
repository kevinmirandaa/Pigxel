/** Bandeja de notificaciones DERIVADA de los datos (sin guardar nada en la base de datos). Sin React Native. */
import type { Goal, NotificationPrefs, Subscription } from '../../data/models';
import { toLocalDateString } from '../../lib/planPeriod';
import { goalPercent, reachedThreshold, type GoalThreshold } from './thresholds';

export type InboxItem =
  | { kind: 'subscription'; id: string; subscription: Subscription; overdueDays: number }
  | { kind: 'goal'; id: string; goal: Goal; threshold: GoalThreshold };

export interface InboxInput {
  subscriptions: readonly Subscription[];
  goals: readonly Goal[];
  prefs: Pick<NotificationPrefs, 'subscriptions' | 'goals'>;
  /** Último umbral que el usuario ya vio en la bandeja, por objetivo. */
  seen: Readonly<Record<string, number>>;
  today: Date;
}

const DAY_MS = 86_400_000;

/** Días enteros entre dos "AAAA-MM-DD" (a − b). */
function dayDiff(a: string, b: string): number {
  const [ay = 0, am = 1, ad = 1] = a.split('-').map(Number);
  const [by = 0, bm = 1, bd = 1] = b.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / DAY_MS);
}

export function buildInbox({ subscriptions, goals, prefs, seen, today }: InboxInput): InboxItem[] {
  const todayKey = toLocalDateString(today);
  const items: InboxItem[] = [];

  if (prefs.subscriptions) {
    const due = subscriptions
      .filter((s) => s.status === 'active')
      .map((s) => ({ s, key: toLocalDateString(new Date(s.nextChargeAt)) }))
      .filter(({ key }) => key <= todayKey)
      .sort((a, b) => a.key.localeCompare(b.key) || a.s.name.localeCompare(b.s.name, 'es'));
    for (const { s, key } of due) {
      items.push({
        kind: 'subscription',
        id: `sub-${s.id}`,
        subscription: s,
        overdueDays: dayDiff(todayKey, key),
      });
    }
  }

  if (prefs.goals) {
    const reached = goals
      .map((goal) => ({ goal, threshold: reachedThreshold(goalPercent(goal)) }))
      .filter(
        (x): x is { goal: Goal; threshold: GoalThreshold } =>
          x.threshold !== null && x.threshold > (seen[x.goal.id] ?? 0),
      )
      .sort((a, b) => b.threshold - a.threshold || a.goal.name.localeCompare(b.goal.name, 'es'));
    for (const { goal, threshold } of reached) {
      items.push({ kind: 'goal', id: `goal-${goal.id}-${threshold}`, goal, threshold });
    }
  }
  return items;
}

/** Texto de vencimiento: "Se cobra hoy" / "Venció hace 1 día" / "Venció hace N días". */
export function dueText(overdueDays: number): string {
  if (overdueDays <= 0) return 'Se cobra hoy';
  return overdueDays === 1 ? 'Venció hace 1 día' : `Venció hace ${overdueDays} días`;
}
