/**
 * Parámetros de movimiento (v1.1.0). Resortes cortos y firmes; con "reducir movimiento" del sistema nada anima
 * (los componentes comprueban `useReducedMotion`).
 */
export const motion = {
  /** Escala al presionar. */
  pressScale: 0.97,
  pressSpring: { damping: 18, stiffness: 420, mass: 0.6 },
  /** Gota de la barra de pestañas. */
  dropSpring: { damping: 13, stiffness: 170, mass: 0.85 },
  /** Gota líquida: seguimiento del dedo (firme), amplitud al tocar (rebota) y al soltar (vuelve con rebote). */
  dragSpring: { damping: 20, stiffness: 320, mass: 0.7 },
  lensSpring: { damping: 11, stiffness: 240, mass: 0.7 },
  lensReleaseSpring: { damping: 9, stiffness: 170, mass: 0.8 },
  /** Aterrizaje de dígitos del OTP. */
  landSpring: { damping: 12, stiffness: 260, mass: 0.7 },
  /** Retorno de las filas deslizables. */
  swipeSpring: { damping: 20, stiffness: 260, mass: 0.7 },
} as const;
