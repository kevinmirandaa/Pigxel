/**
 * Colores del Figma (modo CLARO, sin tocar) + paleta oscura estilo iOS. Fuente del claro: design-spec/tokens.md +
 * muestreo de design-spec/screens/*.png (ver docs/measurements.md; npm run measure). Rojo y verde SOLO para montos y
 * tarjetas de categoría. Los componentes leen los colores con `useColors()` (ver theme/ThemeProvider); estos objetos
 * son la ÚNICA fuente de colores literales de la app (una prueba lo comprueba). Detalle claro → oscuro en
 * docs/tema-oscuro.md.
 */
export const lightColors = {
  // Superficies
  bg: '#F4F4F4',
  /** Las pantallas de autenticación (y error 404) tienen fondo BLANCO. */
  authBg: '#FFFFFF',
  card: '#FFFFFF',
  border: '#EAEAEA',
  // Texto
  textPrimary: '#000000',
  textSecondary: '#8F8F8F',
  /** Placeholders de campos y detalle del estado vacío. */
  textPlaceholder: '#C1C1C1',
  // Controles
  segment: '#F0F0F0',
  segmentActive: '#FFFFFF',
  search: '#EBEBEB',
  /** Relleno de los campos de las pantallas de auth (fondo blanco). */
  fieldAuth: '#F0F0F0',
  /** Casillas del código de verificación. */
  otpCell: '#EAEAEA',
  divider: '#EAEAEA',
  chevron: '#C1C1C1',
  iconMuted: '#C1C1C1',
  /** Caja 44×44 del ícono en filas de detalle (sobre tarjeta blanca). */
  iconBox: '#F4F4F4',
  /** Caja 50×50 del ícono en el menú principal de Ajustes. */
  menuIconBox: '#F5F5F5',
  /** Caja 56×56 del ícono de encabezado en pantallas de detalle. */
  headerIconBox: '#EBEBEB',
  emojiCircle: '#FFFFFF',
  // Estados y datos
  expense: '#FF0000',
  income: '#65CA60',
  /** Montos "Objetivo" y avance de objetivos. */
  blue: '#007FFF',
  toggleOn: '#34C759',
  toggleOff: '#E9E9EB',
  toggleKnob: '#FFFFFF',
  progressTrack: '#E9E9EB',
  infoNoteBg: '#EAF8EE',
  infoNoteText: '#308548',
  chartLine: '#262626',
  tooltipBg: '#262626',
  // Botones
  buttonPrimary: '#000000',
  buttonPrimaryText: '#FFFFFF',
  white: '#FFFFFF',
  black: '#000000',
  /** Segunda y tercera parte del título de bienvenida. */
  titleMuted1: '#5E5E5F',
  titleMuted2: '#AFAFAF',
  /** Colores de los íconos coloridos del menú Agregar (assets/icons/add/*.svg). */
  addPiggy: '#69D95E',
  addNotebook: '#2F6BFF',
  addCard: '#E0B400',
  // ── Tokens semánticos añadidos en v1.5.0 (en claro valen EXACTAMENTE lo que ya se usaba) ──
  /** "Tinta": íconos, cursor, subrayados y texto que en claro es negro y en oscuro blanco. */
  ink: '#000000',
  /** Relleno de campos en píldora (formularios, Consultar, selectores). */
  field: '#FFFFFF',
  /** Fondo de hojas inferiores (FormSheet, SelectionSheet, selector de emoji). */
  sheet: '#F4F4F4',
  /** Barra de agarre de las hojas. */
  grabber: '#D9D9D9',
  /** Texto del tooltip de la gráfica (sobre `tooltipBg`). */
  tooltipText: '#FFFFFF',
  /** Fondo atenuado tras las hojas. */
  backdrop: 'rgba(0,0,0,0.3)',
  /** Casilla del código con error. */
  otpError: '#FFE3E3',
  /** Lupa y texto del buscador. */
  searchIcon: '#5E5E5F',
  /** Líneas de la gráfica (cuadrícula y eje). */
  chartGrid: '#E4E4E4',
  chartAxis: '#D9D9D9',
  /** Sombra del gradiente de la gráfica (color base del degradado bajo la línea). */
  chartFill: '#000000',
  /** Relleno del punto de la gráfica y su borde. */
  chartDot: '#000000',
  chartDotRing: '#FFFFFF',
  /** Bordes de la gota de los botones de vidrio con punto de aviso. */
  badge: '#000000',
  badgeRing: '#FFFFFF',
  /** Texto sobre la acción destructiva (Eliminar). */
  onDestructive: '#FFFFFF',
  /** Sombra de la perilla del interruptor. */
  knobShadow: 'rgba(0,0,0,0.15)',
  /** Capa sobre la imagen de fondo de bienvenida (en claro no hay: la imagen se ve como en el Figma). */
  welcomeScrim: 'rgba(0,0,0,0)',
  /** Paleta del brandbook (igual en ambos temas). */
  brand: {
    objective: '#000000',
    creativity: '#454544',
    balance: '#A6A6A6',
    life: '#D9D9D9',
  },
} as const;

/** Forma común de los dos esquemas (strings; los valores claros literales quedan en `lightColors`). */
export type Colors = {
  [K in keyof typeof lightColors]: (typeof lightColors)[K] extends string
    ? string
    : (typeof lightColors)[K];
};

export const darkColors: Colors = {
  bg: '#000000',
  authBg: '#000000',
  card: '#1C1C1E',
  border: '#2C2C2E',
  textPrimary: '#FFFFFF',
  textSecondary: '#8E8E93',
  textPlaceholder: '#636366',
  segment: '#1C1C1E',
  segmentActive: '#3A3A3C',
  search: '#1C1C1E',
  fieldAuth: '#1C1C1E',
  otpCell: '#2C2C2E',
  divider: '#38383A',
  chevron: '#636366',
  iconMuted: '#636366',
  iconBox: '#2C2C2E',
  menuIconBox: '#2C2C2E',
  headerIconBox: '#2C2C2E',
  emojiCircle: '#2C2C2E',
  expense: '#FF453A',
  income: '#30D158',
  blue: '#0A84FF',
  toggleOn: '#30D158',
  toggleOff: '#39393D',
  toggleKnob: '#FFFFFF',
  progressTrack: '#2C2C2E',
  infoNoteBg: '#12301A',
  infoNoteText: '#5DD67C',
  chartLine: '#FFFFFF',
  tooltipBg: '#F2F2F7',
  buttonPrimary: '#FFFFFF',
  buttonPrimaryText: '#000000',
  white: '#FFFFFF',
  black: '#000000',
  titleMuted1: '#A1A1A6',
  titleMuted2: '#636366',
  addPiggy: '#69D95E',
  addNotebook: '#4F86FF',
  addCard: '#F0C419',
  ink: '#FFFFFF',
  field: '#1C1C1E',
  sheet: '#1C1C1E',
  grabber: '#48484A',
  tooltipText: '#000000',
  backdrop: 'rgba(0,0,0,0.55)',
  otpError: '#4A1F1F',
  searchIcon: '#8E8E93',
  chartGrid: '#2C2C2E',
  chartAxis: '#3A3A3C',
  chartFill: '#FFFFFF',
  chartDot: '#FFFFFF',
  chartDotRing: '#000000',
  badge: '#FFFFFF',
  badgeRing: '#000000',
  onDestructive: '#FFFFFF',
  knobShadow: 'rgba(0,0,0,0.4)',
  welcomeScrim: 'rgba(0,0,0,0.82)',
  brand: {
    objective: '#000000',
    creativity: '#454544',
    balance: '#A6A6A6',
    life: '#D9D9D9',
  },
};

export type ColorScheme = 'light' | 'dark';
export const colorSchemes: Record<ColorScheme, Colors> = { light: lightColors, dark: darkColors };
export type ColorName = keyof Omit<Colors, 'brand'>;
