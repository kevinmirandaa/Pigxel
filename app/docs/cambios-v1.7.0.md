# Cambios v1.7.0 · código OTP por correo (registro, inicio de sesión y recuperar contraseña)

> **Histórico.** El código OTP de esta versión se retiró de la app (ver `docs/futuro-otp.md`; tag `otp-auth-v1.7.0`).

Sin cambios de esquema ni `service_role`. El diseño de `verify-code` y `OtpField` NO cambia.

## Flujos

1. **Registro:** Crear cuenta → `signUp` → pantalla de código ("Te enviamos un código de 6 dígitos a k***@gmail.com.") → `verifyCode({ purpose: 'signup' })` (`verifyOtp type: 'signup'`) → sesión. Requiere **Confirm email = ON** en Supabase. Un correo ya registrado no da error en Supabase con Confirm email activo (devuelve un usuario sin identidades): el repositorio lo detecta y dice "Ya existe una cuenta con ese correo".
2. **Inicio de sesión (contraseña + código):** `requestLoginCode`: `signInWithPassword` → si es correcta se **descarta esa sesión localmente** (`signOut({ scope: 'local' })`) y se envía el código con `signInWithOtp({ shouldCreateUser: false })` → pantalla de código → `verifyCode({ purpose: 'login' })` (`verifyOtp type: 'email'`) → recién ahí hay sesión. Una contraseña incorrecta nunca pide código. Mientras se comprueba la contraseña, los eventos de sesión se silencian (`gate` en el repositorio) para que la guarda de la app no deje entrar antes del código. Si la cuenta nunca confirmó su correo, se reenvía el código de confirmación y se abre la pantalla con propósito `signup`.
3. **Recuperar contraseña:** igual que antes (`resetPasswordForEmail` → `verifyOtp type: 'recovery'` → nueva contraseña), con la misma pantalla de código (`purpose: 'recovery'`).

## Pantalla de código (un solo componente)

`verify-code?email=…&purpose=signup|login|recovery`. "Reenviar código" con cuenta regresiva de **60 s** (antes 59), mensajes en español (`toFriendlyOtpError`), correo enmascarado, la flecha atrás vuelve al paso correcto (`backRoute`) y, si el usuario sale a medias, no queda sesión (en recuperación se sigue cerrando la sesión al salir de "Nueva contraseña"). Se mantienen `selectIsAuthenticated` y `recovering`.

**Mensajes:** Supabase usa el mismo `otp_expired` ("Token has expired or is invalid") para un código equivocado y para uno vencido (duran 1 hora), por eso el mensaje los explica juntos: "El código es incorrecto o ya venció (duran 1 hora). Revísalo o pide uno nuevo." Códigos `invalid_otp` → "Código incorrecto. Revísalo e inténtalo de nuevo."; límite de intentos/correos → "Demasiados intentos…" / "Ya te enviamos un código hace poco…"; sin red → "Sin conexión…".

## Mock

El código válido en modo mock es **`123456`** (`MOCK_OTP_CODE`).

## Pruebas

- **Unitarias:** máquina de estados (a dónde vuelve cada propósito y qué pasa al verificar), enmascarar correo, cuenta regresiva de 60 s, mapeo de errores de Supabase, y el flujo del mock.
- **Integración con DOS usuarios fijos ya confirmados** (`TEST_USER_A_*` / `TEST_USER_B_*` en `app/.env.test`, ignorado por git; plantilla `.env.test.example`). Con Confirm email activo ya no se pueden crear usuarios al vuelo. Las pruebas inician con `signInWithPassword`, **limpian los datos del usuario al empezar y al terminar** (`scripts/lib/test-users.ts`: borra movimientos, cuentas, suscripciones y objetivos, restaura las 8 categorías, los ajustes y el perfil) y **no crean usuarios**. Si falta `.env.test` avisan y salen sin fallar. Adaptadas: `test:supabase`, `test:supabase-data`, `test:supabase-extra` (el usuario "C" vacío es A tras limpiarlo), `test:forms-flow`, `test:settings-flow`, `test:delete-flow`, `test:notifications-flow`, `test:export-flow` y `test:auth-flow`. Se conserva el aislamiento RLS entre A y B.
- `npm run test:create-users` crea (una vez) A y B con el registro normal; con Confirm email activo quedan sin confirmar y hay que confirmarlos en Supabase.
- `test:auth-flow` solo cubre lo verificable sin leer correos: contraseña incorrecta no pide código ni deja sesión (ni sesiones hacia la app); códigos incorrectos de registro, inicio y recuperación fallan en español sin sesión; cambio y actualización de contraseña (se restaura la original). El reenvío y el **camino feliz con el código real del correo se prueban a mano en Expo Go** (`TEST_AUTH_SEND_EMAILS=1` activa la prueba del reenvío, que envía correos reales y Supabase limita ~2/hora con su SMTP).

## Pasos del cliente en Supabase

1. **Authentication › Providers › Email:** activar **Confirm email**.
2. **Authentication › Email Templates:** en **Confirm signup**, **Magic Link** y **Reset password** reemplazar el enlace por el código con `{{ .Token }}`:
   - _Confirm signup_ — Asunto: `Tu código de Pigxel`. Cuerpo: `<h2>Confirma tu correo</h2><p>Tu código de verificación es:</p><h1>{{ .Token }}</h1><p>Escríbelo en la app. Vence en 1 hora. Si no creaste una cuenta en Pigxel, ignora este correo.</p>`
   - _Magic Link_ (es el que usa el inicio de sesión) — Asunto: `Tu código para iniciar sesión en Pigxel`. Cuerpo: `<h2>Inicia sesión en Pigxel</h2><p>Tu código de verificación es:</p><h1>{{ .Token }}</h1><p>Escríbelo en la app. Vence en 1 hora. Si no fuiste tú, cambia tu contraseña.</p>`
   - _Reset password_ — Asunto: `Código para recuperar tu contraseña`. Cuerpo: `<h2>Recupera tu contraseña</h2><p>Tu código de verificación es:</p><h1>{{ .Token }}</h1><p>Escríbelo en la app para crear una nueva contraseña. Vence en 1 hora. Si no lo pediste, ignora este correo.</p>`
3. **Authentication › SMTP Settings:** activar **SMTP propio** (Gmail con contraseña de aplicación, o Brevo): el correo por defecto de Supabase solo permite ~2 correos por hora y no sirve para el registro y el inicio de sesión con código.
4. **Authentication › Users › Add user:** crear **dos usuarios de prueba** marcando "Auto Confirm User" (o `npm run test:create-users` y confirmarlos), y copiar `app/.env.test.example` a `app/.env.test` con sus correos y contraseñas. **Las pruebas borran los datos de esos usuarios: no uses cuentas reales.**
5. Opcional: ajustar **Auth › Rate Limits** (envío de correos y OTP).
