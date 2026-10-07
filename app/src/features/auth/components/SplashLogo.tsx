import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import logo from '@/assets/brand/logo/logo.png';
import logoWhite from '@/assets/brand/logo/logo-blanco.png';
import { useColorSchemeName, useColors, type Colors } from '@/design-system';
import { useMemo } from 'react';

/** Splash: fondo blanco (negro en oscuro, con el logo blanco propio) y el logo pixelado de 160×160 centrado (en el Figma, nodo 1:3 en (131, 357) de 402×874 = centro exacto). */
export function SplashLogo() {
  const styles = useStyles();
  const dark = useColorSchemeName() === 'dark';
  return (
    <View style={styles.root} accessibilityLabel="Pigxel" accessibilityRole="image">
      <Image source={dark ? logoWhite : logo} style={styles.logo} contentFit="contain" />
    </View>
  );
}

const makeStyles = (colors: Colors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.authBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logo: { width: 160, height: 160 },
  });

function useStyles() {
  const colors = useColors();
  return useMemo(() => makeStyles(colors), [colors]);
}
