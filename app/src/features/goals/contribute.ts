/** Lógica pura de "Abonar a un objetivo" (sin React Native). */

/** Nuevo ahorro tras abonar: nunca negativo y nunca por encima de la meta. Lanza si el abono no es válido. */
export function applyContribution(current: number, target: number, amount: number): number {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('El abono debe ser un entero mayor que 0');
  }
  const next = Math.max(0, current) + amount;
  return Math.min(Math.max(0, target), next);
}
