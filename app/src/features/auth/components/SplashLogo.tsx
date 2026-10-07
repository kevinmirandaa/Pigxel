import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import logo from '@/assets/brand/logo/logo.png';
import { useColorSchemeName, useColors, type Colors } from '@/design-system';
import { useMemo } from 'react';

/** Splash: fondo blanco y el logo pixelado de 160×160 centrado (en el Figma, nodo 1:3 en (131, 357) de 402×874 = centro exacto). */
export function SplashLogo() {
  const styles = useStyles();
  const dark = useColorSchemeName() === 'dark';
  return (
    <View style={styles.root} accessibilityLabel="Pigxel" accessibilityRole="image">
      <Image
        source={logo}
        style={styles.logo}
        contentFit="contain"
        tintColor={dark ? '#FFFFFF' : undefined}
      />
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
