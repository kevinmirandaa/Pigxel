import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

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
  const value = useMemo<Theme>(() => ({ scheme, colors: colorSchemes[scheme] }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): Theme => useContext(ThemeContext);
export const useColors = (): Colors => useContext(ThemeContext).colors;
export const useColorSchemeName = (): ColorScheme => useContext(ThemeContext).scheme;
