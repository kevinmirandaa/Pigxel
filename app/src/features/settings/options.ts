/** Opciones de Ajustes › App (sin dependencias de React Native). */
import type { Appearance, LanguageCode, NotificationPrefs } from '../../data/models';

export interface NotificationItem {
  key: keyof Omit<NotificationPrefs, 'email'>;
  title: string;
  subtitle: string;
  /** Nombre del ícono Lucide del design-system. */
  icon: string;
}

/** Las dos filas de Ajustes › Notificaciones (el correo vive en Ajustes › Correo electrónico). */
export const NOTIFICATION_ITEMS: readonly NotificationItem[] = [
  {
    key: 'subscriptions',
    title: 'Suscripciones',
    subtitle: 'Aviso el día de cobro',
    icon: 'credit-card',
  },
  { key: 'goals', title: 'Objetivos', subtitle: 'Al llegar a 50, 75, 90 y 100 %', icon: 'target' },
];

/** Devuelve las preferencias con una sola clave cambiada (no muta el original). */
export function withNotificationPref(
  prefs: NotificationPrefs,
  key: keyof NotificationPrefs,
  value: boolean,
): NotificationPrefs {
  return { ...prefs, [key]: value };
}

export const APPEARANCE_OPTIONS: readonly {
  value: Appearance;
  title: string;
  subtitle: string;
  icon: string;
}[] = [
  { value: 'light', title: 'Claro', subtitle: 'Una apariencia luminosa', icon: 'sun' },
  { value: 'dark', title: 'Oscuro', subtitle: 'Una apariencia oscura', icon: 'moon' },
  {
    value: 'system',
    title: 'Sistema',
    subtitle: 'Usa la apariencia de tu dispositivo',
    icon: 'monitor',
  },
];

/** Nombre nativo (negrita) y nombre en español (gris). */
export const LANGUAGE_OPTIONS: readonly { value: LanguageCode; native: string; spanish: string }[] =
  [
    { value: 'es', native: 'Español', spanish: 'Español' },
    { value: 'en', native: 'English', spanish: 'Inglés' },
    { value: 'pt', native: 'Português', spanish: 'Portugués' },
    { value: 'fr', native: 'Français', spanish: 'Francés' },
    { value: 'de', native: 'Deutsch', spanish: 'Alemán' },
  ];
