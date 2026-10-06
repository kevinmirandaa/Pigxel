// Solo una fila deslizable abierta a la vez: abrir otra cierra la anterior; tocar fuera (Screen) cierra la abierta.
export const registry: { close: (() => void) | null; touchInside: boolean } = {
  close: null,
  touchInside: false,
};

export function registerOpen(close: () => void): void {
  if (registry.close && registry.close !== close) registry.close();
  registry.close = close;
}

export function unregister(close: () => void): void {
  if (registry.close === close) registry.close = null;
}

/** Cierra la fila abierta (si hay una). La llama `Screen` al tocar fuera o al hacer scroll. */
export function closeOpenSwipeRow(): void {
  registry.close?.();
}

/** `Screen` la usa para ignorar el toque que empezó dentro de una fila (p. ej. en su botón "Eliminar"). */
export function consumeSwipeRowTouch(): boolean {
  const inside = registry.touchInside;
  registry.touchInside = false;
  return inside;
}
