# Datos locales (v1.8.0)

Pigxel guarda TODOS los datos en el teléfono (SQLite, `expo-sqlite`, incluido en Expo Go). Supabase se usa para la
**cuenta** (correo, contraseña y código OTP) y para el **respaldo/sincronización**. Con `EXPO_PUBLIC_DATA_SOURCE=local`.

## Qué funciona sin internet

Crear, editar y eliminar cuentas, categorías, movimientos, suscripciones y objetivos; saldos, gráfica, búsqueda, Consultar,
límite, avisos locales y descarga a Excel. **Necesitan internet:** crear cuenta, iniciar sesión y recuperar contraseña
(el código llega por correo), cambiar el correo, eliminar la cuenta, y la **primera vez** en un teléfono (se descargan
los datos de la nube).

## Arquitectura

- `data/local/driver.ts` — interfaz SQL síncrona. `expoDriver.ts` (app) y `scripts/lib/nodeSqliteDriver.ts` (pruebas con
  `node:sqlite`).
- `data/local/schema.ts` — migraciones numeradas (`PRAGMA user_version`). Esquema espejo de Supabase (snake_case), ids de
  cliente (UUID), fechas ISO en texto, `updated_at` y `deleted_at` (borrado lógico) en todas las tablas de datos, tabla
  `outbox` (pendientes de subir), `sync_state` (marcas de descarga) y `meta`.
- `data/local/repositories.ts` — los mismos contratos que Supabase y el mock, con las mismas validaciones y mensajes.
  Cada escritura es atómica, deja la fila en `outbox` y avisa al motor de sincronización.
- `data/local/context.ts` — usuario activo y su base (`pigxel-<userId>.db`): dos cuentas en un teléfono no se mezclan.
  El proxy de repositorios exige sesión.
- `stores/session.ts` abre/cierra la base al cambiar la sesión (`data/local/activation.ts`).
- `getRepositories()` en modo `local` = Auth real (Supabase) + datos locales.

## Reglas

- Saldo = inicial + ingresos − gastos (calculado con SQL, igual que la vista `account_balances`).
- Borrar una cuenta marca borrados sus movimientos; borrar una categoría deja sus movimientos "Sin categoría".
- Sesión sin internet: si el token venció y no se puede refrescar, se usa la sesión guardada en `SecureStore` (no se
  cierra la sesión por falta de red).
- Cerrar sesión conserva los datos locales de ese usuario; eliminar cuenta borra el archivo.

## Copia de respaldo manual

Ajustes › Privacidad › Respaldo: **Exportar copia** (JSON legible, sin tokens) e **Importar copia** (valida el archivo
completo antes de tocar nada; reemplaza los datos locales y todo queda pendiente de subir, borrados incluidos).

## Límites conocidos

Si se borra la app y no hay respaldo en la nube (migración sin aplicar o sin sincronizar), los datos se pierden: usa
Exportar copia. Un solo dispositivo editando es lo más seguro; con varios, gana el último que llega al servidor.
