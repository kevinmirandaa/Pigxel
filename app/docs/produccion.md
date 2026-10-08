# Producción: configuración, despliegue y límites

## Qué hay que activar en Supabase (una vez)

1. **SQL pendiente:** `supabase/PENDIENTE-APLICAR.sql` (emoji propio por movimiento + columnas de sincronización). Aditivo e idempotente.
2. **Confirm email: APAGADO** (la app crea la cuenta y entra directo; no usa código).
3. **OAuth Server: apagado** (no se usa).
4. **Función `delete-account`** (para "Eliminar cuenta"): código en `supabase/functions/delete-account/index.ts`.
   - Panel: _Edge Functions → Deploy a new function → Via Editor_ → nombre `delete-account` → pega el archivo → Deploy.
   - Consola: `supabase functions deploy delete-account`.
   - Usa la `service_role` solo en el servidor (Supabase la inyecta; nunca va en la app). Borra únicamente al usuario autenticado que la llama.
5. **Contraseña olvidada:** la restablece el dueño (SQL en `docs/cambios-v1.8.0.md`), o se activa más adelante la recuperación por correo (`docs/futuro-otp.md`).

## Datos y copias de seguridad

- Cada teléfono guarda sus datos (SQLite) y los sincroniza con Supabase (`docs/sincronizacion.md`). Supabase gratis: 500 MB, proyectos sin actividad se pausan tras ~7 días (reactivar desde el panel) y hay copias diarias solo en planes de pago → **Ajustes › Privacidad › Exportar copia** como respaldo manual.
- Primer inicio en un teléfono nuevo necesita internet; después funciona sin conexión.

## Identidad de la app (`app.json`)

`com.kevinmiranda.pigxel` (iOS bundleIdentifier y Android package), versión `1.1.0`, `buildNumber`/`versionCode` 1. Cámbialos **antes de la primera compilación** si quieres otro identificador (después no se pueden cambiar sin crear otra app).

## Herramientas de desarrollo

La galería y el índice de pantallas (`src/app/_dev`, `src/core/dev`) solo existen en desarrollo: en la app instalada redirigen al inicio.
`EXPO_PUBLIC_SHOW_DEV_LAUNCHER=true` solo aplica en desarrollo.

## Avisos del asesor de Supabase (revisados)

- **Seguridad:** "Leaked password protection" está apagada. Actívala en _Authentication → Policies/Password security_ si tu plan lo permite (impide contraseñas filtradas conocidas). No bloquea nada de la app.
- **Rendimiento:** "unused index" en los índices `*_sync_idx` es normal ahora (nadie ha sincronizado aún con datos reales): se usan en la descarga incremental.
- RLS activo en todas las tablas y probado (aislamiento entre usuarios en `test:supabase*`, `test:delete-flow`, `test:sync-flow`).

## Vulnerabilidades de `npm audit`

Las que reporta (`@expo/config-plugins` y similares) son herramientas de **compilación**, no código que se ejecute en el teléfono; se resuelven al actualizar Expo.

## Siguiente paso: compilar para instalar

- **Android (APK):** EAS Build (cuenta gratis en expo.dev), perfil `preview` con `buildType: apk`.
- **iPhone:** instalar sin App Store exige una cuenta de Apple Developer (99 USD/año: TestFlight o distribución interna con los UDID de los teléfonos). Sin ella solo es posible compilar con Xcode y un Apple ID gratis, con caducidad de 7 días.
