import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

/**
 * Pantalla de error global. Es AUTÓNOMA a propósito (solo componentes de React Native, sin tema ni datos): si algo
 * falla muy arriba en el árbol, los proveedores de la app pueden no estar disponibles.
 */
export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  const dark = useColorScheme() === 'dark';
  const fg = dark ? '#FFFFFF' : '#000000';
  const muted = dark ? '#8E8E93' : '#7B7B7B';
  return (
    <View style={[styles.root, { backgroundColor: dark ? '#000000' : '#F5F5F5' }]}>
      <Text style={[styles.title, { color: fg }]} accessibilityRole="header">
        Algo salió mal
      </Text>
      <Text style={[styles.body, { color: muted }]}>
        Pigxel tuvo un problema inesperado. Tus datos están a salvo en este teléfono.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reintentar"
        onPress={onRetry}
        style={[styles.button, { backgroundColor: fg }]}
      >
        <Text style={[styles.buttonText, { color: dark ? '#000000' : '#FFFFFF' }]}>Reintentar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 14 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  button: {
    marginTop: 12,
    height: 56,
    alignSelf: 'stretch',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 18, fontWeight: '600' },
});
