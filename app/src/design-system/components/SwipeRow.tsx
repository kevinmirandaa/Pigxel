import { useCallback, useRef, useState, type ReactNode, useMemo } from 'react';
import { LayoutAnimation, Pressable as RNPressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { SWIPE_REVEAL } from '@/lib/swipe';

import { registerOpen, registry, unregister } from '../primitives/swipeRegistry';
import { Text } from '../primitives/Text';

import { useColors } from '../theme';
import { radii } from '../tokens';
import type { Colors } from '../tokens/colors';

export interface SwipeRowProps {
  children: ReactNode;
  /** Pregunta antes de borrar (alerta nativa); `true` = confirmado. Nunca se borra sin confirmar. */
  confirm: () => Promise<boolean>;
  /** Borra de verdad. Si falla, la fila vuelve. */
  onDelete: () => Promise<void>;
  /** Texto para lectores de pantalla ("Cuenta BCR"). */
  accessibilityLabel: string;
  /** Radio del botón (20 en tarjetas). */
  radius?: number;
  /** Fila dentro de una tarjeta compartida (SettingsGroup): recorta y se pinta de blanco. */
  inGroup?: boolean;
}

/**
 * Fila que se desliza a la IZQUIERDA para mostrar "Eliminar" (rojo, por ser destructivo). Tocar el botón pide
 * confirmación con una alerta nativa; si se cancela la fila se cierra, si se confirma se pliega y se borra.
 * Usa el `Swipeable` oficial de react-native-gesture-handler (sin gestos propios): v1.1.0 tenía un gesto a
 * medida que cerraba Expo Go. Solo una fila abierta a la vez (ver swipeRegistry).
 */
export function SwipeRow({
  children,
  confirm,
  onDelete,
  accessibilityLabel,
  radius = radii.card,
  inGroup = false,
}: SwipeRowProps) {
  const styles = useStyles();
  const ref = useRef<SwipeableMethods>(null);
  const busy = useRef(false);
  const [hidden, setHidden] = useState(false);

  const close = useCallback(() => {
    ref.current?.close();
  }, []);

  const request = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const ok = await confirm();
      if (!ok) {
        close();
        return;
      }
      unregister(close);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setHidden(true);
      try {
        await onDelete();
      } catch {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setHidden(false);
        close();
      }
    } finally {
      busy.current = false;
    }
  };

  if (hidden) return null;

  return (
    <View
      style={inGroup ? styles.clip : undefined}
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
      <ReanimatedSwipeable
        ref={ref}
        friction={2}
        overshootRight={false}
        rightThreshold={SWIPE_REVEAL / 2}
        onSwipeableWillOpen={() => registerOpen(close)}
        onSwipeableClose={() => unregister(close)}
        containerStyle={inGroup ? styles.group : undefined}
        renderRightActions={() => (
          <View
            style={[
              styles.action,
              inGroup ? null : styles.actionGap,
              { borderRadius: inGroup ? 0 : radius },
            ]}
          >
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
          </View>
        )}
      >
        {children}
      </ReanimatedSwipeable>
    </View>
  );
}

const makeStyles = (colors: Colors) =>
  StyleSheet.create({
    clip: { overflow: 'hidden' },
    group: { backgroundColor: colors.card },
    action: {
      width: SWIPE_REVEAL,
      backgroundColor: colors.expense,
      overflow: 'hidden',
    },
    actionGap: { marginLeft: 8 },
    actionButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    actionLabel: { color: colors.onDestructive },
  });

function useStyles() {
  const colors = useColors();
  return useMemo(() => makeStyles(colors), [colors]);
}
