import { StyleSheet, View } from 'react-native';

import { iconSize, type LucideName } from '../icons';
import { Icon } from '../primitives/Icon';
import { Text } from '../primitives/Text';
import { layout, radii } from '../tokens';
import { useColors } from '../theme';
import type { Colors } from '../tokens/colors';
import { useMemo } from 'react';

export interface DetailIntroProps {
  icon: LucideName;
  /** Título en negrita bajo el ícono (opcional: Moneda y Categorías solo llevan descripción). */
  title?: string;
  description?: string;
}

/** Introducción centrada de las pantallas de detalle de Ajustes: caja de ícono 56×56, título y descripción gris. */
export function DetailIntro({ icon, title, description }: DetailIntroProps) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.wrap}>
      <View style={styles.box}>
        <Icon name={icon} size={iconSize.header} color={colors.ink} />
      </View>
      {title ? (
        <Text variant="bodyStrong" style={styles.center} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {description ? (
        <Text variant="description" tone="secondary" style={styles.center}>
          {description}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Colors) =>
  StyleSheet.create({
    wrap: { alignItems: 'center', gap: 10, paddingHorizontal: 4 },
    box: {
      width: layout.headerIcon.size,
      height: layout.headerIcon.size,
      borderRadius: radii.headerIcon,
      backgroundColor: colors.headerIconBox,
      alignItems: 'center',
      justifyContent: 'center',
    },
    center: { textAlign: 'center' },
  });

function useStyles() {
  const colors = useColors();
  return useMemo(() => makeStyles(colors), [colors]);
}
