/**
 * Decisión del deslizar-para-eliminar (puro; 'worklet' para usarse en el hilo de UI de Reanimated).
 * `x` es el desplazamiento de la fila (≤ 0: hacia la izquierda).
 */
export type SwipeDecision = 'delete' | 'open' | 'close';

/** Ancho del botón "Eliminar" revelado. */
export const SWIPE_REVEAL = 96;

/**
 * · Deslizamiento LARGO (más del 55 % del ancho de la fila) o lanzado con fuerza más allá del botón → `delete`
 *   (pide confirmación; nunca borra solo).
 * · Pasó la mitad del botón (o va rápido hacia la izquierda) → `open` (se queda abierta mostrando "Eliminar").
 * · Si no → `close` (vuelve con resorte).
 */
export function swipeDecision(
  x: number,
  velocityX: number,
  rowWidth: number,
  reveal: number = SWIPE_REVEAL,
): SwipeDecision {
  'worklet';
  const distance = -x;
  if (distance > rowWidth * 0.55) return 'delete';
  if (distance > reveal * 1.2 && velocityX < -1200) return 'delete';
  if (distance > reveal / 2 || velocityX < -600) return distance > 8 ? 'open' : 'close';
  return 'close';
}

/** Limita el desplazamiento: nunca a la derecha de 0 ni más allá del ancho de la fila. */
export function clampSwipe(x: number, rowWidth: number): number {
  'worklet';
  return Math.min(0, Math.max(-rowWidth, x));
}
