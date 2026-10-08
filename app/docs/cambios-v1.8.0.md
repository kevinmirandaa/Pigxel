# v1.8.0 + v1.9.0: datos en el teléfono, sin internet y con respaldo

Un solo bloque de trabajo (rama `v1.8.0`, con `v1.9.0` apuntando al mismo commit): ver `docs/datos-locales.md` y
`docs/sincronizacion.md`.

## Qué cambió

- Nuevo origen de datos `local` (`EXPO_PUBLIC_DATA_SOURCE=local`, ahora el de tu `.env`): SQLite por usuario + Supabase
  para cuenta y respaldo. `supabase` y `mock` siguen existiendo.
- Sesión que sobrevive sin internet (`readStoredSession` + `INITIAL_SESSION` sin sesión no es un cierre).
- Pantalla "Preparando tus datos" (primera vez en el teléfono) con reintento.
- Ajustes › Privacidad › Respaldo: estado de sincronización, exportar e importar copia (JSON).
- Cerrar sesión avisa si hay cambios sin respaldar.
- Dependencias: `expo-sqlite`, `@react-native-community/netinfo`, `expo-crypto`, `expo-document-picker`.
- Peso del bundle: iOS 6.540 → 6.801 KB (+~260 KB). SQLite viene dentro de Expo Go.

## Pruebas

`test:unit` 228, `test:local` 28, y los 10 scripts de integración con Supabase siguen en verde. `test:sync-flow` pasa en
modo parcial (sin migración) y está listo para el flujo completo.

## Pendiente de aprobar (no se aplicó nada en tu Supabase)

1. `20261008000001_sync_columns.sql` (respaldo y sincronización).
2. `20261007000001_transaction_icon.sql` (emoji propio por movimiento).

## Ajuste: sin código OTP al crear cuenta ni al iniciar sesión

- Decisión del cliente (app sencilla): **crear cuenta** y **iniciar sesión** entran directo con correo y contraseña (`useSignIn`). **Cambiar contraseña** desde Ajustes no pide código.
- Requiere **Confirm email = APAGADO** en Supabase. Si algún día se activa, el registro vuelve a mostrar la pantalla del código (se conserva ese camino).
- El código por correo queda solo para **recuperar contraseña** (`verify-code?purpose=recovery`) y necesita SMTP funcionando.
- `requestLoginCode` y el propósito `login` siguen en la capa de datos (probados) pero la app ya no los usa.
- **Contraseña olvidada:** se quitó el enlace "Olvidé mi contraseña" (decisión del cliente). El dueño del proyecto la restablece a mano en Supabase. Las pantallas `forgot-password`, `verify-code` y `new-password` siguen en el código (sin enlace desde la app) por si se reactiva. SQL de restablecimiento (SQL Editor; sin probar aquí):
  `update auth.users set encrypted_password = crypt('NuevaClave123', gen_salt('bf')), updated_at = now() where email = 'persona@correo.com';`
