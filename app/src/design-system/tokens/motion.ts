/**
 * Parámetros de movimiento (v1.1.0). Resortes cortos y firmes; con "reducir movimiento" del sistema nada anima
 * (los componentes comprueban `useReducedMotion`).
 */
export const motion = {
  /** Escala al presionar. */
  pressScale: 0.97,
  pressSpring: { damping: 18, stiffness: 420, mass: 0.6 },
  /** Gota de la barra de pestañas. */
  dropSpring: { damping: 15, stiffness: 190, mass: 0.8 },
  /** Aterrizaje de dígitos del OTP. */
  landSpring: { damping: 12, stiffness: 260, mass: 0.7 },
  /** Retorno de las filas deslizables. */
  swipeSpring: { damping: 20, stiffness: 260, mass: 0.7 },
} as const;
