import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, useMemo } from 'react';
import { Pressable as RNPressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { OTP_ERROR_STEP_MS, errorClearOrder, landingDelays, parseOtpInput } from '@/lib/otp';

import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { OTP_EXTRA_INSET, layout, motion, radii } from '../tokens';
import { useColors } from '../theme';
import type { Colors } from '../tokens/colors';

export type OtpStatus = 'idle' | 'error' | 'success';

export interface OtpFieldProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
  /** Se llama al completar todas las casillas. */
  onComplete?: (value: string) => void;
  /** `error`: casillas rojas que se vacían de la última a la primera · `success`: franja con marca de verificación y entrada bloqueada. */
  status?: OtpStatus;
  /** Termina la animación de error (el padre limpia el código aquí). */
  onErrorAnimationEnd?: () => void;
}

/**
 * Código de verificación animado (mismo diseño: 6 casillas de 77 de alto, radio 15, relleno `#EAEAEA`, cursor
 * parpadeante). Cada dígito "aterriza" con resorte (en cascada al pegar), al borrar se retira con la animación
 * inversa; el error vacía las casillas con tinte rojo y vibración; el éxito las une en una franja con ✓.
 * Un solo TextInput oculto recibe el código (pegar / autocompletar con `oneTimeCode`). Con "reducir movimiento"
 * no hay animaciones (solo cambios instantáneos y los hápticos).
 */
export function OtpField({
  value,
  onChange,
  length = 6,
  autoFocus = false,
  onComplete,
  status = 'idle',
  onErrorAnimationEnd,
}: OtpFieldProps) {
  const colors = useColors();
  const styles = useStyles();
  const inputRef = useRef<TextInput>(null);
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(autoFocus);
  const [cleared, setCleared] = useState(0);
  const digits = value.slice(0, length).split('');
  const active = Math.min(digits.length, length - 1);
  const locked = status === 'success';

  // Cuántos dígitos había antes de este render (para saber cuáles son nuevos y escalonarlos).
  const [lengths, setLengths] = useState({ previous: 0, current: 0 });
  if (lengths.current !== digits.length) {
    setLengths({ previous: lengths.current, current: digits.length });
  }
  const delays = new Map(
    landingDelays(lengths.previous, lengths.current).map((d) => [d.index, d.delay]),
  );

  // Error: vibración y vaciado de la última casilla a la primera.
  useEffect(() => {
    if (status !== 'error') return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    const timers = errorClearOrder(length).map((_, k) =>
      setTimeout(() => setCleared(k + 1), reduced ? 0 : (k + 1) * OTP_ERROR_STEP_MS),
    );
    const end = setTimeout(
      () => {
        setCleared(0);
        onErrorAnimationEnd?.();
      },
      reduced ? 0 : (length + 3) * OTP_ERROR_STEP_MS,
    );
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(end);
    };
  }, [status, length, reduced, onErrorAnimationEnd]);

  // Éxito: háptico y franja.
  useEffect(() => {
    if (status === 'success')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [status]);

  const blink = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    blink.set(
      withRepeat(
        withSequence(withTiming(0, { duration: 500 }), withTiming(1, { duration: 500 })),
        -1,
      ),
    );
  }, [blink, reduced]);
  const caretStyle = useAnimatedStyle(() => ({ opacity: blink.get() }));

  return (
    <RNPressable
      accessibilityRole="none"
      accessibilityLabel={`Código de ${length} dígitos`}
      onPress={() => inputRef.current?.focus()}
      style={styles.wrap}
    >
      <TextInput
        ref={inputRef}
        value={value}
        editable={!locked}
        onChangeText={(t) => {
          const clean = parseOtpInput(t, length);
          onChange(clean);
          if (clean.length === length) onComplete?.(clean);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        caretHidden
        accessibilityLabel="Código de verificación"
        style={styles.hidden}
      />
      <View style={styles.row} pointerEvents="none">
        {Array.from({ length }, (_, i) => {
          const digit = digits[i];
          const hidden = status === 'error' && i >= digits.length - cleared;
          return (
            <Cell
              key={i}
              digit={hidden ? undefined : digit}
              delay={delays.get(i) ?? 0}
              tinted={status === 'error' && Boolean(digit)}
              reduced={reduced}
            >
              {!digit && focused && i === active && !locked ? (
                <Animated.View style={[styles.caret, caretStyle]} />
              ) : null}
            </Cell>
          );
        })}
        {locked ? (
          <Animated.View
            entering={ZoomIn.springify()
              .damping(motion.landSpring.damping)
              .reduceMotion(ReduceMotion.System)}
            style={styles.strip}
          >
            <Icon name="check" size={34} color={colors.buttonPrimaryText} />
          </Animated.View>
        ) : null}
      </View>
    </RNPressable>
  );
}

function Cell({
  digit,
  delay,
  tinted,
  reduced,
  children,
}: {
  digit?: string;
  delay: number;
  tinted: boolean;
  reduced: boolean;
  children?: React.ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  const scale = useSharedValue(1);
  const seen = useRef<string | undefined>(undefined);

  // La casilla "aterriza": pulso de escala con resorte cuando entra un dígito nuevo.
  useEffect(() => {
    if (digit && digit !== seen.current && !reduced) {
      scale.set(0.9);
      scale.set(withSpring(1, motion.landSpring));
    }
    seen.current = digit;
  }, [digit, reduced, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={[styles.cell, tinted && { backgroundColor: colors.otpError }, style]}>
      {digit ? (
        <Animated.View
          key={digit}
          entering={FadeInDown.delay(delay)
            .springify()
            .damping(motion.landSpring.damping)
            .reduceMotion(ReduceMotion.System)}
          exiting={FadeOutDown.duration(120).reduceMotion(ReduceMotion.System)}
        >
          <Text
            variant="amount"
            style={[styles.digit, tinted && { color: colors.expense }]}
            allowFontScaling={false}
          >
            {digit}
          </Text>
        </Animated.View>
      ) : (
        children
      )}
    </Animated.View>
  );
}

const makeStyles = (colors: Colors) =>
  StyleSheet.create({
    // Ancho flexible: el bloque es el contenido menos 6 pt por lado y las 6 casillas se reparten ese ancho (mismo espaciado).
    wrap: { alignSelf: 'stretch', marginHorizontal: OTP_EXTRA_INSET },
    row: { flexDirection: 'row', gap: layout.otp.gap },
    cell: {
      flex: 1,
      height: layout.otp.cellHeight,
      borderRadius: radii.otp,
      backgroundColor: colors.otpCell,
      alignItems: 'center',
      justifyContent: 'center',
    },
    digit: { includeFontPadding: false },
    caret: { width: 3, height: 40, borderRadius: 1.5, backgroundColor: colors.ink },
    hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
    strip: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: radii.otp,
      backgroundColor: colors.ink,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

function useStyles() {
  const colors = useColors();
  return useMemo(() => makeStyles(colors), [colors]);
}
