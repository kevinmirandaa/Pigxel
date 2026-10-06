/**
 * Geometría de la barra de pestañas (puro; las funciones llevan 'worklet' para poder usarse en el hilo de UI
 * de Reanimated y siguen siendo JavaScript normal en Node).
 */

/** Posición izquierda del indicador cuando el dedo está en `x` (centrado bajo el dedo, sin salirse de la barra). */
export function indicatorLeftAt(
  x: number,
  step: number,
  activeWidth: number,
  count: number,
): number {
  'worklet';
  const max = (count - 1) * step;
  return Math.min(max, Math.max(0, x - activeWidth / 2));
}

/** Pestaña más cercana al indicador (0-based). */
export function nearestTabIndex(left: number, step: number, count: number): number {
  'worklet';
  const index = Math.round(left / step);
  return Math.min(count - 1, Math.max(0, index));
}

/** Estiramiento de la gota (0–1): crece con la distancia que le falta recorrer, máx. un paso. */
export function dropStretch(distance: number, step: number): number {
  'worklet';
  return Math.min(1, Math.abs(distance) / step);
}
