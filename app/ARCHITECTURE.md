# Pigxel: arquitectura

Expo SDK 57 · React Native · TypeScript estricto · expo-router · SQLite. Todo local, sin servidor.

```
app/
├─ assets/              marca, fondos e íconos
├─ src/
│  ├─ app/              rutas: (auth) · (tabs) · add · consult · notifications
│  ├─ features/         lógica por función (cuentas, movimientos, consultar, copia, exportar…)
│  ├─ design-system/    tokens, piezas visuales y selector de emoji
│  ├─ data/             models · repositories (interfaces) · local (SQLite) · mock · shared
│  ├─ core/ lib/ stores/
├─ scripts/             pruebas y herramientas
└─ docs/
design-spec/            diseño de referencia (las pruebas lo usan)
```

## Reglas

1. Las pantallas importan `features`, `design-system`, `stores` y `lib`.
2. `features` piden datos con `getRepositories()`.
3. `design-system` no conoce datos.
4. Montos: enteros, formateados con `formatCurrency`.

Datos, cuentas y copias: `docs/datos-locales.md`. Compilación: `docs/produccion.md`.
