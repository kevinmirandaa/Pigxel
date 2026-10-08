# Auditoría de código no usado y plan de limpieza (fase 1: solo planificar)

Método: `knip` (archivos, exportaciones, tipos y dependencias sin uso) + `grep` de cada candidato en `src/` y `scripts/` +
revisión manual de cada falso positivo. Estado de partida: rama `v1.8.0`, `tsc`/lint/228 pruebas en verde.

## 1. Hallazgos

### A. Archivos sin ningún uso (se pueden borrar)

| Archivo                                                                                                     | Por qué sobra                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/core/constants.ts`                                                                                     | `APP_NAME`, `CURRENCY_SYMBOL`… nadie lo importa (duplica `tokens/metrics` y `lib/currency`)               |
| `src/lib/index.ts`                                                                                          | barril que nadie importa (todo se importa por archivo)                                                    |
| `src/features/{accounts,categories,consult,goals,notifications,settings,subscriptions}/components/index.ts` | 7 barriles vacíos (`export {}`)                                                                           |
| `src/features/consult/types.ts`, `src/features/notifications/{types.ts,hooks/index.ts,schemas/index.ts}`    | vacíos o re-exportaciones que nadie usa                                                                   |
| `src/features/{accounts,auth,categories,goals,subscriptions,transactions,settings}/types.ts`                | re-exportan modelos de `@/data` que nadie importa desde ahí                                               |
| `src/features/goals/progress.ts`                                                                            | `goalProgress` nunca se usa (el repositorio calcula el avance)                                            |
| `src/features/settings/exportData.ts` (+ sus pruebas)                                                       | exportación JSON de "Descargar datos": reemplazada por el Excel de movimientos y por la copia de respaldo |
| `src/design-system/components/DetailCards.tsx`                                                              | `SubscriptionCard`/`GoalCard`: las pantallas de gestión usan `ListRow`                                    |
| `src/design-system/components/OtpInput.tsx`                                                                 | alias antiguo; solo lo usa la galería de desarrollo (se cambia a `OtpField`)                              |
| `src/design-system/primitives/ScreenPlaceholder.tsx`                                                        | las 31 pantallas ya son reales                                                                            |
| `src/design-system/icons/generated.tsx`                                                                     | íconos SVG antiguos: la app usa Lucide (`icons/lucide.tsx`)                                               |

### B. Imágenes y recursos sin uso

| Recurso                                                                                                                                                                                            | Estado                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `assets/icons/**` (36 SVG: add, categories, settings, tabs, ui)                                                                                                                                    | solo los importaba `generated.tsx` (sin uso). Los originales siguen en `design-spec/` y en el tag `v1.0.0` |
| `assets/brand/app-icon.png`                                                                                                                                                                        | icono viejo; `app.json` usa `icon-app-1024.png`                                                            |
| `assets/brand/logo/{logo-fondo-blanco.png, logo.svg, logo-blanco.svg, logo-white-original.png}`                                                                                                    | 4 archivos (2 SVG de 1,4 MB) que nadie referencia; solo se usan `logo.png` y `logo-blanco.png`             |
| **Se conservan**: `welcome-bg.png`, `logo.png`, `logo-blanco.png`, `splash-icon.png`, `splash-icon-dark.png`, `adaptive-icon.png`, `icon-app-1024.png`, `icon-app.png` (archivo maestro del icono) |

### C. Código muerto dentro de archivos que sí se usan

`useTheme` (ThemeProvider), `useScreenMetrics` + tipo `ScreenMetrics`, `TabBar` (alias de `FloatingTabBar`), `dayLabel` (dates),
`MIN_SUPPORTED_WIDTH`/`MAX_PHONE_WIDTH` (metrics), `nunitoFontFamilies` (typography), `useRecordAnnounced`, `useNotifState`,
`updateNotifState`, `announcedThreshold` (notifications/hooks), `usePressScale` (solo se usa dentro de `Pressable`).

### D. Exportaciones innecesarias (se usan solo dentro de su archivo)

~30 constantes/funciones exportadas sin necesidad (`createLocal*Repository`, `MIGRATIONS`, `pushPending`, `pullChanges`, `setMeta`, `PAGE_SIZE`,
`BACKUP_VERSION`, `backupSchema`, `REMINDER_HOUR`, `MAX_REMINDERS`, `HOME_RECENT_LIMIT`, `computeRemaining`, `consultSchema`, `clamp`, `startOfDay`,
`formatAmountDigits`, `localDay`, `luminance`, `notifStateKey`, `hasNotificationPermission`, `CONTACT_PLACEHOLDER`, `MAX_RECENT_EMOJIS`, …).
Inofensivas; se les quita `export` para dejar claro qué es API pública. **Las exportaciones de tipos `XxxProps`** (85) se dejan: es la convención de componentes.

### E. Dependencias

| Paquete                                                                                                                           | Veredicto                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `react-native-svg-transformer` + bloque `svg` de `metro.config.js` + `declare module '*.svg'`                                     | sobran al borrar los SVG (se conserva `react-native-svg`: lo usan `LineChart`, `TabIcon`, `SmileGlyph`) |
| `react-dom`, `expo-linking`, `react-native-screens`, `react-native-worklets`, `babel-preset-expo`                                 | **se conservan**: dependencias de Expo Router / Reanimated que npm no ve en el código                   |
| `expo-notifications`, `expo-document-picker`, `expo-file-system`, `expo-crypto`, `@react-native-community/netinfo`, `expo-sqlite` | se usan; falta declarar algunos plugins en `app.json` (ver sección 4)                                   |

### F. Scripts y documentación

`scripts/build-icons.ts`, `scripts/build-icon-docs.ts` y los comandos `build:icons`/`docs:icons` (pipeline de íconos SVG, obsoleto); las pruebas que
exigían los SVG "de respaldo" y `docs/fidelity-iconos.md` pierden sentido. `docs/cambios-v1.7.0.md` y `docs/fidelity-auth.md` describen el OTP/recuperación ya retirados
(se marcan como históricos). Sin tocar: `prompts/`, `design-spec/`, `scripts/seed-demo.ts` (herramienta de desarrollo opcional).

## 2. Lo que NO es basura (falsos positivos / decisiones)

- `babel.config.js`, `metro.config.js`: los usa el empaquetador. · `expo-updates` en `app.json`: aviso falso.
- `src/app/_dev/*`, `src/core/dev/*` (galería e índice de pantallas): el cliente los conserva. **Se ocultan en producción** (ver 4).
- `OtpField`, `lib/otp.ts`, `lib/countdown.ts`, `features/auth/future/*`: OTP guardado para el futuro (`docs/futuro-otp.md`).
- `src/data/mock`, `src/data/supabase/repositories/*` y `DATA_SOURCE=supabase|mock`: base de las pruebas de integración y del modo de desarrollo.
- `scripts/*.test.ts`, `scripts/test-*.ts`: pruebas.

## 3. Orden de limpieza (fase 2) — de menor a mayor riesgo

1. Archivos vacíos y barriles sin uso (A, primeras 5 filas). Verificación: `tsc` + `knip`.
2. Código muerto (C) y `ScreenPlaceholder`, `DetailCards`, `OtpInput` (galería → `OtpField`), `goals/progress.ts`, `exportData.ts` y sus pruebas.
3. Pipeline de íconos antiguo: `generated.tsx`, `assets/icons/**`, `build-icons`, `build-icon-docs`, `react-native-svg-transformer`, config SVG, pruebas asociadas.
4. Imágenes de marca sin uso (B).
5. Quitar `export` sobrante (D).
6. Documentos históricos marcados; `docs/` y `ARCHITECTURE.md` al día.
7. Re-ejecutar `knip` (debe quedar sin hallazgos reales), `tsc`, lint, prettier, las 228 pruebas, las pruebas de integración y los `expo export` iOS/Android.

## 4. Lo que falta o conviene mejorar (para producción), por prioridad

**Bloquea instalar/usar:**

1. `app.json` sin `ios.bundleIdentifier`, `android.package`, `ios.buildNumber`/`android.versionCode`, permisos y plugin de `expo-notifications`; sin `eas.json`.
2. La función **`delete-account`** (Edge Function) no existe: "Eliminar cuenta" avisa "no disponible". Se agrega su código y la guía de despliegue.
3. Rutas `_dev` accesibles en producción: deben quedar fuera de la app instalada.

**Calidad:** 4. Límite de crecimiento: Actividad carga todos los movimientos y los pinta en un `ScrollView` (con miles de filas sería lento): paginar/virtualizar. 5. `ErrorBoundary` global (pantalla amable si algo se rompe) y revisión de `console.*` / `TODO`. 6. `adaptive-icon.png` (Android) y splash a rehacer con el icono nuevo al empaquetar. 7. Accesibilidad: etiquetas en botones de vidrio y contraste (hecho en gran parte; revisar). 8. Documentos históricos (OTP) marcados; hoja de ruta al día.

## 5. Plan de auditoría total (fase 3)

Tipos y lint; pruebas unitarias; integración con Supabase (datos, RLS, sincronización, exportación, notificaciones, borrado); revisión manual de cada módulo
(auth, datos locales, sincronización, formularios, listas, ajustes, notificaciones, exportación, tema, deslizar, barra de pestañas), de la configuración de
compilación y de seguridad (secretos, RLS, almacenamiento seguro); bundles iOS y Android en los tres modos de datos; y la lista de verificación manual en Expo Go.
