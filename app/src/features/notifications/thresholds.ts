/** Umbrales de avance de un objetivo y sus textos (sin React Native). */
import type { Goal } from '../../data/models';

export const GOAL_THRESHOLDS = [50, 75, 90, 100] as const;
export type GoalThreshold = (typeof GOAL_THRESHOLDS)[number];

export const THRESHOLD_TEXT: Record<GoalThreshold, string> = {
  50: 'Vas a la mitad',
  75: 'Estás cerca',
  90: 'Casi lo logras',
  100: '¡Lograste tu objetivo!',
};

/** Avance entero 0–100 hacia abajo (99,6 % NO cuenta como 100): el 100 solo llega con la meta completa. */
export function goalPercent(goal: Pick<Goal, 'currentAmount' | 'targetAmount'>): number {
  if (!(goal.targetAmount > 0)) return 0;
  if (goal.currentAmount >= goal.targetAmount) return 100;
  return Math.max(0, Math.min(99, Math.floor((goal.currentAmount / goal.targetAmount) * 100)));
}

/** Mayor umbral alcanzado por un avance (null si aún no llega al 50 %). */
export function reachedThreshold(percent: number): GoalThreshold | null {
  let found: GoalThreshold | null = null;
  for (const t of GOAL_THRESHOLDS) if (percent >= t) found = t;
  return found;
}

/**
 * Umbral que hay que avisar ahora: el mayor alcanzado que supera al último ya avisado. Si se cruzan varios de un
 * golpe (p. ej. de 40 % a 80 %) avisa solo el mayor (75), y nunca repite uno ya avisado.
 */
export function newlyCrossed(
  percent: number,
  announced: number | undefined,
  previousPercent?: number,
): GoalThreshold | null {
  const reached = reachedThreshold(percent);
  if (reached === null) return null;
  // Solo cuenta lo que ESTE avance cruzó: nada por debajo de lo que ya se había alcanzado antes.
  const before = previousPercent === undefined ? 0 : (reachedThreshold(previousPercent) ?? 0);
  return reached > Math.max(announced ?? 0, before) ? reached : null;
}

export function goalNotificationText(
  goalName: string,
  threshold: GoalThreshold,
): { title: string; body: string } {
  return { title: goalName, body: THRESHOLD_TEXT[threshold] };
}
