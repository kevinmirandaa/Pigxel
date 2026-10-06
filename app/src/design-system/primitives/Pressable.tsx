import * as Haptics from 'expo-haptics';
import {
  Pressable as RNPressable,
  StyleSheet,
  type PressableProps as RNPressableProps,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '../tokens/motion';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

export interface PressableProps extends RNPressableProps {
  /** Vibración ligera al presionar (iOS). */
  haptic?: boolean;
  /** Escala al presionar (0,97 por defecto); `false` la desactiva. */
  pressScale?: number | false;
  /** Atenúa al presionar (por defecto sí). */
  dim?: boolean;
}

/**
 * Hook del efecto de toque: escala con resorte al presionar y vuelve al soltar. Con "reducir movimiento"
 * del sistema no anima (la escala queda en 1). Una sola implementación para toda la app.
 */
export function usePressScale(
  target: number | false = motion.pressScale,
  dimOnPress = true,
  baseOpacity = 1,
) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const enabled = target !== false && !reduced;
  const dim = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    opacity: baseOpacity * dim.get(),
    transform: [{ scale: scale.get() }],
  }));
  return {
    style,
    onPressIn: () => {
      if (dimOnPress) dim.set(0.7);
      if (enabled) scale.set(withSpring(target as number, motion.pressSpring));
    },
    onPressOut: () => {
      if (dimOnPress) dim.set(withTiming(1, { duration: 120 }));
      if (enabled) scale.set(withSpring(1, motion.pressSpring));
    },
  };
}

/** Pressable de la app: háptico ligero opcional, atenuación al presionar y escala con resorte (`usePressScale`). */
export function Pressable({
  haptic = true,
  pressScale = motion.pressScale,
  dim = true,
  onPress,
  onPressIn,
  onPressOut,
  style,
  ...rest
}: PressableProps) {
  const flat = StyleSheet.flatten(
    typeof style === 'function' ? style({ pressed: false, hovered: false }) : style,
  );
  // Respeta la opacidad que pone quien llama (p. ej. botón deshabilitado) y la multiplica por la atenuación.
  const press = usePressScale(
    pressScale,
    dim,
    typeof flat?.opacity === 'number' ? flat.opacity : 1,
  );
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      onPressIn={(event) => {
        press.onPressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        press.onPressOut();
        onPressOut?.(event);
      }}
      onPress={(event) => {
        if (haptic) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(event);
      }}
      style={[
        typeof style === 'function' ? style({ pressed: false, hovered: false }) : style,
        press.style,
      ]}
    />
  );
}
