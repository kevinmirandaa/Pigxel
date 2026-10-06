import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '../primitives/Text';
import { layout } from '../tokens';
import { GlassButton } from './GlassButton';

export interface ScreenHeaderProps {
  title: string;
  /** Pantallas de formulario/detalle: botón de vidrio "atrás" (y=20) y título bajo él (y=98). */
  onBack?: () => void;
  /** Acciones a la derecha (botones de vidrio). En detalle va en la fila del botón atrás (x=325, y=20). */
  right?: ReactNode;
  /** `tab` = pestañas principales: título 32 a la izquierda (39, 45) y acciones a la derecha (y=40). */
  variant?: 'detail' | 'tab';
}

/**
 * Cabecera de pantalla.
 *  · `detail` (por defecto): botón atrás + título 32 Bold (alto de línea 35) en x=36, y=98.
 *  · `tab`: título 32 Bold en (39, 45) y botones de vidrio a la derecha, solapados 8 pt como en Figma.
 */
export function ScreenHeader({ title, onBack, right, variant = 'detail' }: ScreenHeaderProps) {
  if (variant === 'tab') {
    return (
      <View style={styles.tabRow}>
        <Text variant="title" style={styles.tabTitle} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {right ? <View style={styles.tabActions}>{right}</View> : null}
      </View>
    );
  }
  return (
    <View style={styles.detailRow}>
      <View style={styles.side}>
        {onBack ? (
          <GlassButton icon="chevron-left" accessibilityLabel="Volver" onPress={onBack} />
        ) : null}
      </View>
      <View style={[styles.side, styles.sideEnd]}>{right}</View>
      <View pointerEvents="none" style={styles.titleLayer}>
        <Text
          variant="navTitle"
          numberOfLines={1}
          accessibilityRole="header"
          style={styles.navTitle}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

/**
 * Acciones de la cabecera (campana + "+" en Cuentas). En el Figma los botones de 50 se solapan 8 pt (x=283 y 325);
 * aquí van SEPARADOS con 10 pt limpios (normalización) y `overlap` permite recuperar el solape original.
 */
export function HeaderActions({
  children,
  overlap = false,
}: {
  children: ReactNode;
  overlap?: boolean;
}) {
  return <View style={[styles.actions, { gap: overlap ? -8 : 10 }]}>{children}</View>;
}

const styles = StyleSheet.create({
  // Pantallas secundarias: [atrás] · título centrado y pequeño · [acción]. Mismo margen lateral que el contenido.
  detailRow: {
    marginTop: layout.backButtonTop,
    marginBottom: 24,
    paddingHorizontal: layout.backButtonLeft,
    height: layout.glassButtonSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  side: { width: layout.glassButtonSize, height: layout.glassButtonSize, justifyContent: 'center' },
  sideEnd: { alignItems: 'flex-end' },
  // El título ocupa toda la fila (centrado real) con espacio para los botones a cada lado.
  titleLayer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: layout.backButtonLeft + layout.glassButtonSize + 12,
    right: layout.backButtonLeft + layout.glassButtonSize + 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: { textAlign: 'center' },
  // Pestañas principales: título 32 y botones de vidrio centrados con él, mismos márgenes izquierdo y derecho.
  tabRow: {
    marginTop: layout.tabTitleTop,
    paddingLeft: layout.tabTitleLeft,
    paddingRight: layout.headerButtonsRight,
    height: layout.glassButtonSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabTitle: { flexShrink: 1 },
  tabActions: { justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
