import { formatCurrency } from '../../lib/formatCurrency';
import type { LimitStatus } from './calc';

/** Textos del aviso de Consultar cuando una compra supera el límite. `null` si no lo supera. */
export function limitNotice(
  status: LimitStatus,
  limitAmount: number,
): { title: string; detail: string } | null {
  if (!status.exceeds) return null;
  return {
    title: `Esta compra supera tu límite de ${formatCurrency(limitAmount)}`,
    detail: `${formatCurrency(status.over)} por encima`,
  };
}
