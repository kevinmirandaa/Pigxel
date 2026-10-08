/**
 * Textos y utilidades del código OTP, GUARDADOS PARA EL FUTURO (la app hoy no usa código: crear cuenta e iniciar sesión
 * entran directo con correo y contraseña). Ver docs/futuro-otp.md. Sin React Native.
 */

/** "kevin@gmail.com" → "k***@gmail.com". Nunca muestra el correo completo. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.trim().split('@');
  if (!domain) return local ? `${local.charAt(0)}***` : '';
  if (!local) return `***@${domain}`;
  return `${local.charAt(0)}***@${domain}`;
}

export const CODE_TITLE = 'Ingresa el código de verificación';
export const RESENT_MESSAGE = 'Te enviamos un nuevo código';

/** Subtítulo con el correo enmascarado. */
export function codeSubtitle(email: string): string {
  const masked = maskEmail(email);
  return masked
    ? `Te enviamos un código de 6 dígitos a ${masked}.`
    : 'Te enviamos un código de 6 dígitos a tu correo.';
}
