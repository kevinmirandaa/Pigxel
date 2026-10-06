import * as Haptics from 'expo-haptics';
import {
  Pressable as RNPressable,
  type PressableProps as RNPressableProps,
  type PressableStateCallbackType,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { motion } from '../tokens/motion';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

export interface PressableProps extends RNPressableProps {
  /** Vibración ligera al presionar (iOS). */
  haptic?: boolean;
  /** Escala al presionar (0,97 por defecto); `false` la desactiva. */
  pressScale?: number | false;
}

/**
 * Hook del efecto de toque: escala con resorte al presionar y vuelve al soltar. Con "reducir movimiento"
 * del sistema no anima (la escala queda en 1). Una sola implementación para toda la app.
 */
export function usePressScale(target: number | false = motion.pressScale) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const enabled = target !== false && !reduced;
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => {
      if (enabled) scale.set(withSpring(target as number, motion.pressSpring));
    },
    onPressOut: () => {
      if (enabled) scale.set(withSpring(1, motion.pressSpring));
    },
  };
}

/** Pressable de la app: háptico ligero opcional, atenuación al presionar y escala con resorte (`usePressScale`). */
export function Pressable({
  haptic = true,
  pressScale = motion.pressScale,
  onPress,
  onPressIn,
  onPressOut,
  style,
  ...rest
}: PressableProps) {
  const press = usePressScale(pressScale);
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
      style={(state: PressableStateCallbackType) => [
        typeof style === 'function' ? style(state) : style,
        state.pressed && { opacity: 0.7 },
        press.style,
      ]}
    />
  );
}
