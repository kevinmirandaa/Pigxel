import { StyleSheet, View, ActivityIndicator } from 'react-native';

import { syncNow } from '@/data/local/sync/service';
import { useSyncStore } from '@/data/local/sync/store';
import { PrimaryButton, Text, TextLink, useColors } from '@/design-system';
import { useCloseSession } from '@/features/sync/useCloseSession';

/**
 * Primera vez en este teléfono: se descargan los datos de la nube a la base local. Solo se ve una vez (y solo
 * necesita internet esa vez); después la app abre directo, con o sin conexión.
 */
export function BootstrapScreen() {
  const colors = useColors();
  const status = useSyncStore((s) => s.status);
  const error = useSyncStore((s) => s.error);
  const closeSession = useCloseSession();
  const failed = status === 'offline' || status === 'error';

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {failed ? (
        <>
          <Text variant="heading" style={styles.center}>
            No pudimos descargar tus datos
          </Text>
          <Text variant="description" tone="secondary" style={styles.center}>
            {status === 'offline'
              ? 'Necesitas internet la primera vez que abres Pigxel en este teléfono. Conéctate e inténtalo de nuevo.'
              : (error ?? 'Ocurrió un problema. Inténtalo de nuevo.')}
          </Text>
          <View style={styles.actions}>
            <PrimaryButton label="Reintentar" withArrow={false} onPress={() => void syncNow()} />
            <TextLink onPress={() => void closeSession()}>Cerrar sesión</TextLink>
          </View>
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.textSecondary} />
          <Text variant="heading" style={styles.center}>
            Preparando tus datos
          </Text>
          <Text variant="description" tone="secondary" style={styles.center}>
            Solo tarda un momento la primera vez.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 36 },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 16, alignItems: 'center', marginTop: 12 },
});
