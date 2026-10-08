# Cambios v1.5.0 · tema oscuro

Sin cambios de esquema. Detalle de paleta, mecanismo y excepciones en `docs/tema-oscuro.md`.

## Etapas (un commit por etapa)

1. **Tokens por tema:** `lightColors` (= v1.4.0, congelado en una instantánea) y `darkColors`; `ThemeProvider` + `useColors()`.
2. **Barrido de colores fijos:** el `colors` estático desaparece; 45 archivos pasan a `useColors()` y los `StyleSheet.create` globales con colores son `makeStyles(colors)` + `useStyles()` (transformación automática con la API de TypeScript y revisión manual de los casos especiales: `Text`, `Icon`, `Card`, `IconCircle`, `add/index`). Colores literales sueltos → tokens (`backdrop`, `grabber`, `searchIcon`, gráfica, insignia, etc.).
3. **Vidrio:** `glassDark` y `GlassSurface` según el tema; `colorScheme` del vidrio nativo.
4. **Sistema:** `StatusBar`, fondo de navegación, `keyboardAppearance`, `userInterfaceStyle: automatic`, capa sobre la imagen de bienvenida, tinte del logo del splash, `Appearance.setColorScheme` para componentes nativos.
5. **Apariencia:** Claro / Oscuro / Sistema cambian la app al instante; respaldo local para el primer fotograma.

## Pruebas

Mismas claves en ambos esquemas; valores claros idénticos a v1.4.0; contraste WCAG ≥ 4,5:1 en 13 pares del oscuro; resolución de "Sistema"; ningún color literal fuera de los tokens (con excepciones documentadas); ningún import del antiguo `colors`.

## Logo blanco (splash en oscuro)

- Nuevo `assets/brand/logo/logo-blanco.png` (y copia `assets/brand/splash-icon-dark.png`) aportado por el cliente. El splash interno usa el logo blanco real en oscuro (antes se teñía el logo negro) y `app.json` define la variante oscura del splash nativo (fondo negro). El splash nativo solo se ve en una build propia, no en Expo Go.

## Tarjetas sin borde (v1.5.0)

- Se quita el trazo gris de las tarjetas (`Card`), campos (`PillInput`, `SelectorRow`, `SearchField`, campo de Consultar) y del botón de emoji; el borde rojo de error en los campos se conserva. Radio de tarjeta 20 → 24 (`radii.card`, también el botón Eliminar). El vidrio (botones, píldoras, barra) y el selector segmentado mantienen su trazo.

## Ajustes finales (v1.5.0)

- **Icono de la app:** `assets/brand/icon-app.png` (2000 px) se usa como icono formal; se generó `icon-app-1024.png` (1024 px, sin transparencia) que es el que referencia `app.json`.
- **Transiciones en oscuro:** tema de navegación (`ThemeProvider` de expo-router) con los colores de la app, fondo de la raíz y de la ventana nativa (`expo-system-ui`) y `contentStyle` en el Stack de `add/` y `notifications/`: ya no asoman bordes claros al cambiar de pantalla.
- **Notificaciones:** cada aviso lleva una campana y se abre a su detalle (`notifications/[id]`); el botón **Pagar** está dentro del detalle de las suscripciones. La lista empieza 24 pt bajo la cabecera.
- **Idioma:** solo Español (se retiraron English, Português, Français y Deutsch hasta tener traducciones).

- **Bienvenida siempre original:** sin capa oscura en ningún tema; la pantalla usa los colores del tema claro (`ForceScheme`) y la barra de estado oscura. Se elimina el token `welcomeScrim`.
