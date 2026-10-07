# Tema oscuro (v1.5.0)

El modo CLARO no cambió: `scripts/fixtures/colors-v1.4.0.json` congela los valores de v1.4.0 y una prueba unitaria exige que `lightColors` los conserve idénticos. Los tokens nuevos (`ink`, `field`, `sheet`, `grabber`, `tooltipText`, `backdrop`, `otpError`, `searchIcon`, `chartGrid`, `chartAxis`, `chartFill`, `chartDot`, `chartDotRing`, `badge`, `badgeRing`, `onDestructive`, `knobShadow`, `welcomeScrim`) valen en claro exactamente lo que antes estaba escrito a mano en cada componente.

## Cómo funciona

- `tokens/colors.ts`: `lightColors` (= v1.4.0) y `darkColors` con las mismas claves; `colorSchemes`.
- `theme/ThemeProvider`: `preference` (Claro / Oscuro / Sistema) + `useColorScheme()` → esquema. Hooks: `useColors()`, `useColorSchemeName()`, `useTheme()`. Con la preferencia fija también llama a `Appearance.setColorScheme` para que alertas, hoja de compartir y teclado nativos sigan a la app y no solo al sistema.
- La preferencia se guarda en AsyncStorage (`usePreferencesStore`, `appearance`) y la raíz espera a que se lea (`usePreferencesHydrated`) junto con las fuentes: el tema correcto se ve desde el primer fotograma, sin parpadeo blanco. `AppearanceSync` lleva `user_settings.appearance` de la cuenta a ese respaldo local al iniciar sesión; en Ajustes › Apariencia el cambio es instantáneo y además se guarda en la cuenta.
- Los estilos que usaban `colors` al importar ahora son `makeStyles(colors)` + `useStyles()` (mismo `StyleSheet`, solo se recalcula al cambiar de tema).
- Vidrio: `glass` (claro, medido del Figma) y `glassDark` (ahumado: relleno blanco 8–22 %, borde 12 % y brillo especular sutil). `GlassSurface` elige según el tema y pasa `colorScheme` al vidrio nativo de iOS 26.

## Paleta (claro → oscuro)

| Token               | Claro (sin cambios) | Oscuro             | Nota  |
| ------------------- | ------------------- | ------------------ | ----- |
| `bg`                | `#F4F4F4`           | `#000000`          |       |
| `authBg`            | `#FFFFFF`           | `#000000`          |       |
| `card`              | `#FFFFFF`           | `#1C1C1E`          |       |
| `border`            | `#EAEAEA`           | `#2C2C2E`          |       |
| `textPrimary`       | `#000000`           | `#FFFFFF`          |       |
| `textSecondary`     | `#8F8F8F`           | `#8E8E93`          |       |
| `textPlaceholder`   | `#C1C1C1`           | `#636366`          |       |
| `segment`           | `#F0F0F0`           | `#1C1C1E`          |       |
| `segmentActive`     | `#FFFFFF`           | `#3A3A3C`          |       |
| `search`            | `#EBEBEB`           | `#1C1C1E`          |       |
| `fieldAuth`         | `#F0F0F0`           | `#1C1C1E`          |       |
| `otpCell`           | `#EAEAEA`           | `#2C2C2E`          |       |
| `divider`           | `#EAEAEA`           | `#38383A`          |       |
| `chevron`           | `#C1C1C1`           | `#636366`          |       |
| `iconMuted`         | `#C1C1C1`           | `#636366`          |       |
| `iconBox`           | `#F4F4F4`           | `#2C2C2E`          |       |
| `menuIconBox`       | `#F5F5F5`           | `#2C2C2E`          |       |
| `headerIconBox`     | `#EBEBEB`           | `#2C2C2E`          |       |
| `emojiCircle`       | `#FFFFFF`           | `#2C2C2E`          |       |
| `expense`           | `#FF0000`           | `#FF453A`          |       |
| `income`            | `#65CA60`           | `#30D158`          |       |
| `blue`              | `#007FFF`           | `#0A84FF`          |       |
| `toggleOn`          | `#34C759`           | `#30D158`          |       |
| `toggleOff`         | `#E9E9EB`           | `#39393D`          |       |
| `toggleKnob`        | `#FFFFFF`           | `#FFFFFF`          | igual |
| `progressTrack`     | `#E9E9EB`           | `#2C2C2E`          |       |
| `infoNoteBg`        | `#EAF8EE`           | `#12301A`          |       |
| `infoNoteText`      | `#308548`           | `#5DD67C`          |       |
| `chartLine`         | `#262626`           | `#FFFFFF`          |       |
| `tooltipBg`         | `#262626`           | `#F2F2F7`          |       |
| `buttonPrimary`     | `#000000`           | `#FFFFFF`          |       |
| `buttonPrimaryText` | `#FFFFFF`           | `#000000`          |       |
| `white`             | `#FFFFFF`           | `#FFFFFF`          | igual |
| `black`             | `#000000`           | `#000000`          | igual |
| `titleMuted1`       | `#5E5E5F`           | `#A1A1A6`          |       |
| `titleMuted2`       | `#AFAFAF`           | `#636366`          |       |
| `addPiggy`          | `#69D95E`           | `#69D95E`          | igual |
| `addNotebook`       | `#2F6BFF`           | `#4F86FF`          |       |
| `addCard`           | `#E0B400`           | `#F0C419`          |       |
| `ink`               | `#000000`           | `#FFFFFF`          |       |
| `field`             | `#FFFFFF`           | `#1C1C1E`          |       |
| `sheet`             | `#F4F4F4`           | `#1C1C1E`          |       |
| `grabber`           | `#D9D9D9`           | `#48484A`          |       |
| `tooltipText`       | `#FFFFFF`           | `#000000`          |       |
| `backdrop`          | `rgba(0,0,0,0.3)`   | `rgba(0,0,0,0.55)` |       |
| `otpError`          | `#FFE3E3`           | `#4A1F1F`          |       |
| `searchIcon`        | `#5E5E5F`           | `#8E8E93`          |       |
| `chartGrid`         | `#E4E4E4`           | `#2C2C2E`          |       |
| `chartAxis`         | `#D9D9D9`           | `#3A3A3C`          |       |
| `chartFill`         | `#000000`           | `#FFFFFF`          |       |
| `chartDot`          | `#000000`           | `#FFFFFF`          |       |
| `chartDotRing`      | `#FFFFFF`           | `#000000`          |       |
| `badge`             | `#000000`           | `#FFFFFF`          |       |
| `badgeRing`         | `#FFFFFF`           | `#000000`          |       |
| `onDestructive`     | `#FFFFFF`           | `#FFFFFF`          | igual |
| `knobShadow`        | `rgba(0,0,0,0.15)`  | `rgba(0,0,0,0.4)`  |       |
| `welcomeScrim`      | `rgba(0,0,0,0)`     | `rgba(0,0,0,0.82)` |       |

Notas de la paleta: fondo negro puro, tarjetas `#1C1C1E`, campos y cajas `#2C2C2E`, divisores `#38383A`; el "negro de marca" (botón primario, subrayado, cursor, íconos) pasa a blanco con texto negro (`ink`, `buttonPrimary*`); rojo, verde y azul son los de iOS en oscuro (`#FF453A`, `#30D158`, `#0A84FF`). Contraste de los pares clave ≥ 4,5:1, comprobado por una prueba (`contrastRatio`).

## Excepciones al "ningún color literal fuera de los tokens"

Una prueba falla si aparece un color literal en `src` salvo en: `tokens/colors.ts` (la fuente), `tokens/shadows.ts` (degradados del vidrio claro y oscuro), `icons/generated.tsx` e `icons/iconTokens.ts` (OBSOLETOS, ya no se importan), `emoji/emoji-data.json` y `SplashLogo.tsx` (tinte blanco del logo monocromo en oscuro).

## Sistema

- `StatusBar`: texto claro en oscuro. Fondo de navegación (`Stack`) con `colors.bg` en la raíz; las capas de Ajustes, pestañas y auth ya leen `useColors()`.
- Teclado: `keyboardAppearance` en todos los campos (formularios, buscador, Consultar, selector de emoji).
- `app.json`: `userInterfaceStyle: "automatic"`.
- Bienvenida: la imagen de fondo se conserva; en oscuro lleva una capa `welcomeScrim` (negro 82 %) para que el título blanco se lea. En claro no hay capa.
- `RefreshControl` con `tintColor`, `ActivityIndicator` ya usaba tokens.

## Revisión por pantalla (código; no se vio en un dispositivo)

Se recorrieron las 37 pantallas navegables y sus estados (vacío, carga, error, hoja abierta, fila deslizada) buscando colores fijos: no queda ninguno fuera de los tokens (prueba automática). Puntos que requieren ojo humano en Expo Go: vidrio y gota de la barra, imagen de bienvenida con la capa, logo del splash en blanco, íconos de color del menú Agregar sobre `#2C2C2E`, gráfica de Actividad y fila deslizada.

## Puntos dudosos / limitaciones

- La pantalla de arranque NATIVA (antes de que cargue JS) sigue blanca en oscuro: `expo-splash-screen` necesitaría una imagen de logo blanca que no existe en `assets/` (no se reemplaza ni se crea). El splash de JavaScript sí es oscuro.
- Íconos de color del menú Agregar: `addNotebook` y `addCard` se aclaran un poco en oscuro.
- Si el logo de marca no fuera monocromo, el tinte blanco del splash no sería correcto (se asume el logo negro pixelado de la marca).
