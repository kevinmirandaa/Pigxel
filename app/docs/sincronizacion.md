# Sincronización (v1.9.0)

La base local es la fuente de verdad de la interfaz. En segundo plano, con internet, los cambios se **suben** y los de
otros dispositivos se **bajan**. Código: `data/local/sync/engine.ts` (puro, probado con un servidor falso),
`supabaseRemote.ts` (Supabase), `service.ts` + `features/sync/SyncProvider.tsx` (app).

## Migración (obligatoria para el respaldo): `supabase/migrations/20261008000001_sync_columns.sql`

Aditiva e idempotente: `updated_at` (la pone el servidor en cada UPDATE con el trigger existente) y `deleted_at` en
cuentas, categorías, movimientos, suscripciones y objetivos; índices `(user_id, updated_at)`; índice único de categorías
solo entre las no borradas; vista `account_balances` que ignora lo borrado. **Sin aplicarla** la app funciona igual en
el teléfono, importa los datos existentes una vez y avisa "Respaldo en la nube pendiente de activar" (los cambios nuevos
quedan en la bandeja de salida y suben cuando se aplique). Además `20261007000001_transaction_icon.sql` (emoji propio de
cada movimiento; opcional).

## Cómo funciona

- **Subir:** cada escritura deja `(tabla, id)` en `outbox`. Se sube el estado ACTUAL de la fila con `upsert` por id
  (idempotente; el borrado lógico es un campo más), en orden de dependencias (cuentas y categorías antes que movimientos).
  Error de red → se detiene sin perder nada. Error permanente (clave foránea, RLS, restricción) → la fila se aparta
  (`dead`) y no bloquea el resto.
- **Bajar:** por tabla, filas con `updated_at >=` última marca, paginadas (500). No pisa filas con cambios pendientes.
- **Conflictos:** gana el último en llegar al servidor (el servidor pone `updated_at`). Un borrado lógico gana a ediciones
  anteriores. Limitación: dos teléfonos editando la misma fila a la vez → se queda la versión que subió después.
- **Cuándo:** al iniciar sesión, al volver a la app, al recuperar conexión, cada 3 min y 1,5 s después de cada cambio.
- **Primer teléfono / app reinstalada:** descarga todo (pantalla "Preparando tus datos"; solo la primera vez).
- **Cerrar sesión:** intenta sincronizar y avisa si quedan cambios sin respaldar.
- **Estado:** Ajustes › Privacidad › Respaldo ("Sincronizado hace 2 min", "Sin conexión · N cambios pendientes", …).

## Pruebas

`npm run test:local` (28 pruebas: SQLite real + servidor falso), `npm run test:sync-flow` (contra Supabase con los
usuarios fijos; completo solo con la migración aplicada).
