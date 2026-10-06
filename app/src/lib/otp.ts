/** Código de verificación (OTP). Sin dependencias de React Native. */
export const OTP_LENGTH = 6;

/**
 * Normaliza lo escrito o pegado en el campo del código: solo dígitos, máximo `length`.
 * Pegar "123 456" o "Tu código es 123456" deja "123456"; borrar un carácter retrocede una casilla.
 */
export function parseOtpInput(input: string, length: number = OTP_LENGTH): string {
  return (input ?? '').replace(/\D/g, '').slice(0, length);
}

export const isOtpComplete = (value: string, length: number = OTP_LENGTH): boolean =>
  new RegExp(`^\\d{${length}}$`).test(value);

/** Pausa entre casillas cuando varios dígitos aterrizan a la vez (pegar el código completo). */
export const OTP_CASCADE_MS = 20;
/** Pausa entre casillas al vaciarse por un error (de la última a la primera). */
export const OTP_ERROR_STEP_MS = 45;

/**
 * Retraso de aterrizaje de cada dígito NUEVO (cascada). Los dígitos que ya estaban no se vuelven a animar.
 * landingDelays(0, 6) → [0, 20, 40, 60, 80, 100] · landingDelays(3, 4) → [0] (casilla 3).
 */
export function landingDelays(
  previousLength: number,
  nextLength: number,
  stepMs: number = OTP_CASCADE_MS,
): { index: number; delay: number }[] {
  const out: { index: number; delay: number }[] = [];
  for (let i = Math.max(0, previousLength); i < nextLength; i += 1) {
    out.push({ index: i, delay: (i - Math.max(0, previousLength)) * stepMs });
  }
  return out;
}

/** Orden en que se vacían las casillas con error: de la última a la primera. */
export function errorClearOrder(length: number): number[] {
  return Array.from({ length }, (_, i) => length - 1 - i);
}
