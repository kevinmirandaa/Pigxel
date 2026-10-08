# Código OTP: guardado para el futuro

Hoy la app **no usa código**: crear cuenta e iniciar sesión entran con correo y contraseña; cambiar la contraseña es desde
Ajustes; si se olvida, la restablece el dueño en Supabase (ver `docs/cambios-v1.8.0.md`). Mantén **Confirm email apagado**.

## Qué se conserva

- **Animación y diseño:** `OtpField` (`src/design-system/components/OtpField.tsx`, usa `lib/otp.ts`): dígitos que aterrizan, cascada al
  pegar, error en rojo que vacía las casillas, franja de éxito con ✓.
- **Pantalla:** `src/features/auth/future/VerifyCodeView.tsx` (la pantalla del código sin datos: recibe `onVerify` y `onResend`),
  con su cuenta regresiva de reenvío y los textos (`otpText.ts`: correo enmascarado, título, subtítulo).
- **Implementación completa anterior (datos, flujos, pruebas):** git tag `otp-auth-v1.7.0`
  (`git show otp-auth-v1.7.0:app/src/data/supabase/repositories/auth.ts`).

## Cómo reactivarlo

1. Supabase: activar Confirm email, SMTP propio y plantillas con `{{ .Token }}` (Confirm signup, Magic Link, Reset password).
2. Recuperar del tag `otp-auth-v1.7.0` los métodos de `AuthRepository` (`requestLoginCode`, `verifyCode`, `resendCode`,
   `requestPasswordReset`, `verifyResetCode`, `updatePassword`), sus hooks y las rutas `(auth)/verify-code`, `forgot-password`,
   `new-password`, y conectar `VerifyCodeView` a esos métodos.
3. Nota de seguridad: el código al iniciar sesión era una compuerta de la app, no una barrera del servidor (Supabase no trae
   2FA por correo; el 2FA real sería MFA de Supabase).
