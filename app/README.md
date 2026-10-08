# Pigxel

App de finanzas personales (iOS primero, Android también): cuentas, ingresos y gastos, saldo total, objetivos,
suscripciones y "Consultar" (cuánto te queda después de una compra). Expo SDK 57 · React Native · TypeScript ·
SQLite en el teléfono + Supabase (cuenta y respaldo).

## Arrancar

```bash
npm install
cp .env.example .env        # completa EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start -c           # abre Expo Go en el iPhone
```

`EXPO_PUBLIC_DATA_SOURCE`: `local` (recomendado: datos en el teléfono, funciona sin internet y se respalda en Supabase),
`supabase` (solo nube) o `mock` (datos de ejemplo en memoria).

## Pruebas

| Comando                                                                                                                                                                                                              | Qué cubre                                                                                      | ¿Red? |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----- |
| `npm run test:unit`                                                                                                                                                                                                  | Lógica pura, esquemas, mapeos, diseño, producción (223)                                        | No    |
| `npm run test:local`                                                                                                                                                                                                 | SQLite real + servidor falso: datos locales, sincronización, copia de respaldo (28)            | No    |
| `npm run test:supabase`, `test:supabase-data`, `test:supabase-extra`, `test:forms-flow`, `test:settings-flow`, `test:delete-flow`, `test:notifications-flow`, `test:export-flow`, `test:auth-flow`, `test:sync-flow` | Integración real contra Supabase con dos usuarios fijos (`.env.test`, ver `.env.test.example`) | Sí    |
| `npx tsc --noEmit`, `npm run lint`, `npx prettier --check .`, `npx expo-doctor`, `npm run responsive-check`                                                                                                          | Tipos, estilo, configuración, anchos 360–430 pt                                                | No    |

## Dónde está cada cosa

`ARCHITECTURE.md` (mapa), `docs/produccion.md` (qué activar en Supabase y cómo compilar), `docs/datos-locales.md` y
`docs/sincronizacion.md` (datos sin internet y respaldo), `docs/hoja-de-ruta.md` (lo pendiente), `docs/auditoria-y-plan-de-limpieza.md`.
`design-spec/` y `prompts/` (fuera de esta carpeta) son la referencia de diseño y los encargos: no se modifican.
