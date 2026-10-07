/** Resolución del tema (sin React Native): preferencia del usuario + esquema del sistema → claro u oscuro. */
import type { ColorScheme } from '../tokens/colors';

export type ThemePreference = 'light' | 'dark' | 'system';

export function resolveScheme(
  preference: ThemePreference,
  system: 'light' | 'dark' | null | undefined,
): ColorScheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

/** Cualquier valor guardado desconocido se trata como "sistema". */
export function normalizePreference(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}
