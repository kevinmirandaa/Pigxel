import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { radii } from '../tokens';
import { useColors } from '../theme';

export interface CardProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /** Relleno de la tarjeta (el color de tarjeta del tema por defecto). */
  backgroundColor?: string;
  /** Sin efecto desde v1.5.0: las tarjetas ya no llevan borde (se conserva por compatibilidad). */
  borderless?: boolean;
}

/** Tarjeta de radio 24 (antes 20), sin borde: solo el relleno del tema. */
export function Card({ children, style, radius = radii.card, backgroundColor }: CardProps) {
  const colors = useColors();
  return (
    <View
      style={[{ backgroundColor: backgroundColor ?? colors.card, borderRadius: radius }, style]}
    >
      {children}
    </View>
  );
}
