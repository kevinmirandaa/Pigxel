/** Registro LOCAL por usuario de qué umbrales de objetivos ya se avisaron / vieron (sin tocar la base de datos). */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface NotifState {
  /** Último umbral cuyo aviso local ya se disparó, por objetivo. */
  announced: Record<string, number>;
  /** Último umbral que el usuario ya vio en la bandeja, por objetivo. */
  seen: Record<string, number>;
}

export const EMPTY_STATE: NotifState = { announced: {}, seen: {} };
export const notifStateKey = (userId: string): string => `pigxel.notifications.${userId}`;

const isRecord = (v: unknown): v is Record<string, number> =>
  typeof v === 'object' && v !== null && Object.values(v).every((n) => typeof n === 'number');

/** Lee y valida lo guardado; cualquier dato roto se descarta. */
export function parseNotifState(raw: string | null): NotifState {
  if (!raw) return EMPTY_STATE;
  try {
    const value = JSON.parse(raw) as Partial<NotifState>;
    return {
      announced: isRecord(value.announced) ? value.announced : {},
      seen: isRecord(value.seen) ? value.seen : {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

/** Sube un umbral sin retroceder nunca (un umbral ya registrado no se baja). */
export function withThreshold(
  map: Readonly<Record<string, number>>,
  goalId: string,
  threshold: number,
): Record<string, number> {
  return { ...map, [goalId]: Math.max(map[goalId] ?? 0, threshold) };
}

export async function loadNotifState(userId: string): Promise<NotifState> {
  try {
    return parseNotifState(await AsyncStorage.getItem(notifStateKey(userId)));
  } catch {
    return EMPTY_STATE;
  }
}

export async function saveNotifState(userId: string, state: NotifState): Promise<void> {
  try {
    await AsyncStorage.setItem(notifStateKey(userId), JSON.stringify(state));
  } catch {
    // Sin almacenamiento: el aviso puede repetirse una vez más, nunca rompe la app.
  }
}
