# Pigxel

App de finanzas personales (iOS y Android): cuentas, ingresos y gastos, saldo total, objetivos, suscripciones y
"Consultar" (cuánto te queda después de una compra). Expo SDK 57 · React Native · TypeScript · SQLite.

**100 % local:** los datos viven solo en el teléfono. No hay servidor, nube ni conexión a internet.

## Arrancar

```bash
npm install
npx expo start -c
```

`EXPO_PUBLIC_DATA_SOURCE`: `local` (por defecto, la app real) o `mock` (datos de ejemplo en memoria).

## Pruebas

| Comando                                                                | Qué cubre                                               |
| ---------------------------------------------------------------------- | ------------------------------------------------------- |
| `npm run test:unit`                                                    | Lógica pura, esquemas, diseño y producción              |
| `npm run test:local`                                                   | SQLite real: datos, cuentas locales y exportar/importar |
| `npx tsc --noEmit`, `npm run lint`, `npx prettier --check src scripts` | Tipos y estilo                                          |

## Dónde está cada cosa

`ARCHITECTURE.md` (mapa), `docs/datos-locales.md` (bases de datos, cuentas y copias), `docs/produccion.md`
(compilación).
