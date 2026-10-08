/**
 * Flujo del código de 6 dígitos del correo (registro, inicio de sesión y recuperar contraseña). Lógica pura, sin
 * React Native: qué pantalla sigue en cada paso, a dónde vuelve cada propósito, y los textos.
 *
 *  · signup   : Crear cuenta → código → sesión.
 *  · login    : correo + contraseña (comprobada) → código → sesión.
 *  · recovery : correo → código → nueva contraseña → iniciar sesión.
 */
import type { OtpPurpose } from '../../data/models';

export const VERIFY_CODE_ROUTE = '/(auth)/verify-code';

export const OTP_PURPOSES: readonly OtpPurpose[] = ['signup', 'login', 'recovery'];

/** Cualquier valor desconocido de la ruta se trata como recuperación (el flujo original). */
export function parsePurpose(value: unknown): OtpPurpose {
  return value === 'signup' || value === 'login' || value === 'recovery' ? value : 'recovery';
}

/** "kevin@gmail.com" → "k***@gmail.com". Nunca muestra el correo completo. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.trim().split('@');
  if (!domain) return local ? `${local.charAt(0)}***` : '';
  if (!local) return `***@${domain}`;
  return `${local.charAt(0)}***@${domain}`;
}

/** Parámetros de la pantalla del código. */
export function codeScreenParams(email: string, purpose: OtpPurpose) {
  return { pathname: VERIFY_CODE_ROUTE, params: { email, purpose } } as const;
}

/** Pantalla a la que vuelve la flecha atrás de la pantalla del código (sin dejar sesión a medias). */
export function backRoute(purpose: OtpPurpose): string {
  switch (purpose) {
    case 'signup':
      return '/(auth)/sign-up';
    case 'login':
      return '/(auth)/sign-in';
    case 'recovery':
      return '/(auth)/forgot-password';
  }
}

export type AfterVerify = { kind: 'session' } | { kind: 'route'; href: string };

/** Qué pasa cuando el código es correcto: registro e inicio de sesión → hay sesión; recuperación → nueva contraseña. */
export function afterVerify(purpose: OtpPurpose): AfterVerify {
  return purpose === 'recovery'
    ? { kind: 'route', href: '/(auth)/new-password' }
    : { kind: 'session' };
}

export const CODE_TITLE = 'Ingresa el código de verificación';

/** Subtítulo con el correo enmascarado. */
export function codeSubtitle(email: string): string {
  const masked = maskEmail(email);
  return masked
    ? `Te enviamos un código de 6 dígitos a ${masked}.`
    : 'Te enviamos un código de 6 dígitos a tu correo.';
}

/** Aviso tras reenviar. */
export const RESENT_MESSAGE = 'Te enviamos un nuevo código';
