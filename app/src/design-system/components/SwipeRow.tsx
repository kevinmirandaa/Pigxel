import { useState, type ReactNode } from 'react';
import { Pressable as RNPressable, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { SWIPE_REVEAL, clampSwipe, swipeDecision } from '@/lib/swipe';

import { registerOpen, registry, unregister } from '../primitives/swipeRegistry';
import { Text } from '../primitives/Text';
import { colors, motion } from '../tokens';

export interface SwipeRowProps {
  children: ReactNode;
  /** Pregunta antes de borrar (alerta nativa); `true` = confirmado. Nunca se borra sin confirmar. */
  confirm: () => Promise<boolean>;
  /** Borra de verdad. Se llama cuando la fila ya se plegó; si falla, la fila vuelve. */
  onDelete: () => Promise<void>;
  /** Texto para lectores de pantalla ("Cuenta BCR"). */
  accessibilityLabel: string;
  /** Radio del botón (20 en tarjetas). */
  radius?: number;
  /** Fila dentro de una tarjeta compartida (SettingsGroup): recorta y se pinta de blanco. */
  inGroup?: boolean;
}

/** Resorte de la fila. Lleva 'worklet' porque se llama desde los gestos (hilo de UI): sin esto, la app se cierra. */
function settleTo(to: number, reduced: boolean) {
  'worklet';
  return reduced ? withTiming(to, { duration: 0 }) : withSpring(to, motion.swipeSpring);
}

/**
 * Fila que se desliza a la IZQUIERDA para eliminar: revela bajo ella un botón rojo "Eliminar" (rojo por ser
 * destructivo). Un deslizamiento largo (o tocar el botón) pide confirmación; si se cancela la fila vuelve con
 * resorte, si se confirma se pliega (altura y opacidad) y se borra. Pan con `activeOffsetX` y `failOffsetY`:
 * el scroll vertical no se bloquea. Acción de accesibilidad "Eliminar" para VoiceOver.
 */
export function SwipeRow({
  children,
  confirm,
  onDelete,
  accessibilityLabel,
  radius = 20,
  inGroup = false,
}: SwipeRowProps) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const width = useSharedValue(1);
  const height = useSharedValue(0);
  const fold = useSharedValue(1);
  const folding = useSharedValue(false);
  const [open, setOpen] = useState(false);
  const busy = useSharedValue(false);

  const settle = (to: number) => settleTo(to, reduced);

  const close = () => {
    x.set(settle(0));
    setOpen(false);
    unregister(close);
  };
  const markOpen = () => {
    registerOpen(close);
    setOpen(true);
  };

  const unfold = () => {
    fold.set(withTiming(1, { duration: reduced ? 0 : 180 }));
    folding.set(false);
    x.set(settle(0));
    setOpen(false);
  };
  const runDelete = async () => {
    try {
      await onDelete();
    } catch {
      unfold();
    } finally {
      busy.set(false);
    }
  };
  const startFold = () => {
    folding.set(true);
    fold.set(
      withTiming(0, { duration: reduced ? 0 : 220 }, (finished) => {
        if (finished) runOnJS(runDelete)();
      }),
    );
  };

  const request = async () => {
    if (busy.get()) return;
    busy.set(true);
    const ok = await confirm();
    if (!ok) {
      busy.set(false);
      close();
      return;
    }
    unregister(close);
    startFold();
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart(() => {
      start.set(x.get());
    })
    .onUpdate((e) => {
      x.set(clampSwipe(start.get() + e.translationX, width.get()));
    })
    .onEnd((e) => {
      const decision = swipeDecision(x.get(), e.velocityX, width.get());
      if (decision === 'close') {
        x.set(settleTo(0, reduced));
        runOnJS(close)();
      } else {
        x.set(settleTo(-SWIPE_REVEAL, reduced));
        runOnJS(markOpen)();
        if (decision === 'delete') runOnJS(request)();
      }
    });

  const wrapStyle = useAnimatedStyle(() =>
    folding.get()
      ? { height: height.get() * fold.get(), opacity: fold.get(), overflow: 'hidden' as const }
      : {},
  );
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const actionStyle = useAnimatedStyle(() => ({
    width: Math.max(0, -x.get()),
    opacity: x.get() < -1 ? 1 : 0,
  }));

  return (
    <Animated.View
      style={[wrapStyle, inGroup && styles.clip]}
      onLayout={(e) => {
        width.set(e.nativeEvent.layout.width);
        if (!folding.get()) height.set(e.nativeEvent.layout.height);
      }}
      onTouchStart={() => {
        registry.touchInside = true;
      }}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={[{ name: 'delete', label: 'Eliminar' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'delete') void request();
      }}
    >
      <Animated.View style={[styles.action, { borderRadius: inGroup ? 0 : radius }, actionStyle]}>
        <RNPressable
          accessibilityRole="button"
          accessibilityLabel="Eliminar"
          onPress={() => void request()}
          style={styles.actionButton}
        >
          <Text variant="row" style={styles.actionLabel} numberOfLines={1}>
            Eliminar
          </Text>
        </RNPressable>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[inGroup && styles.group, contentStyle]}>
          {children}
          {open ? (
            <RNPressable accessibilityLabel="Cerrar" onPress={close} style={styles.cover} />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  group: { backgroundColor: colors.card },
  action: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.expense,
    overflow: 'hidden',
    alignItems: 'flex-end',
  },
  actionButton: {
    width: SWIPE_REVEAL,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { color: colors.white },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
