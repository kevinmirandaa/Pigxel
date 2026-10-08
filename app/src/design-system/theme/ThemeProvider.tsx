import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { colorSchemes, type ColorScheme, type Colors } from '../tokens/colors';
import { resolveScheme, type ThemePreference } from './scheme';

interface Theme {
  scheme: ColorScheme;
  colors: Colors;
}

const ThemeContext = createContext<Theme>({ scheme: 'light', colors: colorSchemes.light });

/**
 * Tema de la app: `preference` (Claro / Oscuro / Sistema) + `useColorScheme()` del sistema → esquema de colores.
 * Todo lo que dependa del color lee `useColors()`; cambia al instante al cambiar la preferencia o el sistema.
 */
export function ThemeProvider({
  preference,
  children,
}: {
  preference: ThemePreference;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const scheme = resolveScheme(preference, system);
  // Que los componentes NATIVOS (alertas, hoja de compartir, teclado) sigan la preferencia de la app y no solo el sistema.
  useEffect(() => {
    // En RN, `null`/`unspecified` devuelve el control al sistema.
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);
  const value = useMemo<Theme>(() => ({ scheme, colors: colorSchemes[scheme] }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);
export const useColors = (): Colors => useContext(ThemeContext).colors;
export const useColorSchemeName = (): ColorScheme => useContext(ThemeContext).scheme;

/**
 * Fuerza un esquema para una sola pantalla (p. ej. la bienvenida, cuya imagen de fondo es clara en ambos temas).
 * Solo cambia los colores que leen los componentes: no toca el esquema nativo del sistema ni la preferencia guardada.
 */
export function ForceScheme({ scheme, children }: { scheme: ColorScheme; children: ReactNode }) {
  const value = useMemo<Theme>(() => ({ scheme, colors: colorSchemes[scheme] }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
