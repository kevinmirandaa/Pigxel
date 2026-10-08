/**
 * Política de íconos (sin dependencias de React Native).
 *  · Un solo conjunto de línea (Lucide), trazo ABSOLUTO de 2 pt (así lo dibuja el Figma; 2,5 pt en los
 *    campos de auth y en glifos de botones de vidrio), puntas y esquinas redondeadas.
 *  · Tamaño por contexto: ver `iconSize`.
 */
export const iconStroke = {
  /** Trazo estándar en toda la app (2 pt). */
  default: 2,
  /** Campos de auth (medido en el Figma) y botones de vidrio. */
  firm: 2.5,
  /** Íconos grandes (estado vacío, carita del emoji): 3,33 pt medido. */
  large: 3.333,
} as const;

export const iconSize = {
  /** Barra de pestañas flotante. */
  tab: 28,
  /** Caja de ícono en filas de ajustes/detalle (caja 44) y menú principal (caja 50). */
  settingsRow: 20,
  /** Campos en píldora (mail, lock, ojo). */
  field: 20,
  /** Botones de vidrio de símbolo (atrás, +, campana, filtro). */
  glass: 22,
  /** Ícono de encabezado de detalle (caja 56). */
  header: 24,
  /** Chevron / check al final de fila. */
  trailing: 16,
  /** Flecha del botón negro. */
  arrow: 18,
  /** Menú Agregar (ícono de color en círculo de 50). */
  addMenu: 24,
  /** Estado vacío. */
  empty: 40,
} as const;

/** Tonos de color del menú Agregar (medidos en los SVG del Figma). */
export const addMenuTones = {
  piggy: '#69D95E',
  note: '#1261FF',
  card: '#D0C63F',
  goal: '#FF0303',
} as const;
