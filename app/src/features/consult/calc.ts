/**
 * Simulador "¿qué pasa si compro esto?": no toca la base de datos ni bloquea nada.
 * Sin dependencias de React Native.
 */
import type { SpendingLimit } from '../../data/models';

/** Te quedarán = saldo actual − monto. Si es negativo, la UI lo muestra en rojo (ver consultar). */
export function computeRemaining(balance: number, amount: number): number {
  return balance - amount;
}

export interface LimitStatus {
  /** La compra supera el límite (estrictamente: igual al límite NO avisa). */
  exceeds: boolean;
  /** Cuánto se pasa del límite (0 si no lo supera). */
  over: number;
}

const safe = (n: number | undefined): number => (Number.isFinite(n) ? (n as number) : 0);

/**
 * El límite es un TOPE POR COMPRA (v1.2.0): avisa cuando el monto consultado lo supera. Apagado, con monto 0 o
 * sin límite nunca avisa. Informa; nunca bloquea.
 */
export function limitStatus(
  amount: number,
  limit: Pick<SpendingLimit, 'enabled' | 'amount'> | null | undefined,
): LimitStatus {
  const purchase = Math.max(0, safe(amount));
  if (!limit || !limit.enabled || !(limit.amount > 0)) return { exceeds: false, over: 0 };
  const over = purchase - limit.amount;
  return over > 0 ? { exceeds: true, over } : { exceeds: false, over: 0 };
}

export interface ConsultCalcInput {
  /** Saldo total actual (suma de las cuentas). */
  balance: number;
  /** Monto de la compra que se consulta. */
  amount: number;
  /** Límite por compra de Ajustes (opcional). */
  limit?: SpendingLimit | null;
}

export interface ConsultResult extends LimitStatus {
  /** Saldo − monto (puede ser negativo). */
  remaining: number;
  /** `remaining >= 0`. Informativo: nada se bloquea. */
  canAfford: boolean;
}

export function computeConsult({ balance, amount, limit }: ConsultCalcInput): ConsultResult {
  const purchase = Math.max(0, safe(amount));
  const remaining = computeRemaining(safe(balance), purchase);
  return { remaining, canAfford: remaining >= 0, ...limitStatus(purchase, limit) };
}
