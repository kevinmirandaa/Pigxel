// design-spec: app-screens/ajustes-privacidad.png · screens/ajustes-privacidad.png
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import { env } from '@/core/config/env';
import { getRepositories } from '@/data';
import { localContext } from '@/data/local/runtime';
import { refreshSyncInfo, syncNow } from '@/data/local/sync/service';
import { useSyncStore } from '@/data/local/sync/store';
import {
  BackupError,
  buildBackup,
  parseBackup,
  pickBackupText,
  restoreBackup,
  serializeBackup,
  shareBackupFile,
} from '@/features/backup';
import { syncSubtitle } from '@/features/sync';
import {
  Content,
  DetailIntro,
  InfoSheet,
  InlineMessage,
  Screen,
  ScreenHeader,
  SectionTitle,
  SettingsGroup,
  SettingsRow,
  Text,
} from '@/design-system';
import { ExportSheet } from '@/features/export';
import { useSessionStore } from '@/stores';

type Sheet = 'permissions' | 'export' | null;

const DATA_LIST = [
  'Tu perfil: nombre, usuario, correo y teléfono (si lo agregas).',
  'Tus cuentas, categorías, movimientos, suscripciones y objetivos.',
  'Tus ajustes: moneda, límite, notificaciones, apariencia e idioma.',
];

export default function PrivacyScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState<string | null>(null);
  const sync = useSyncStore();
  const local = env.dataSource === 'local';

  const exportCopy = async () => {
    setError(null);
    try {
      const active = localContext.getActive();
      if (!active) return;
      const day = new Date().toISOString().slice(0, 10);
      await shareBackupFile(serializeBackup(buildBackup(active.db)), `Pigxel-copia-${day}.json`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos crear la copia.');
    }
  };
  const importCopy = async () => {
    setError(null);
    try {
      const active = localContext.getActive();
      if (!active) return;
      const text = await pickBackupText();
      if (text === null) return;
      const backup = parseBackup(text); // valida todo antes de tocar nada
      Alert.alert(
        '¿Reemplazar tus datos?',
        `La copia trae ${backup.accounts.length} cuentas y ${backup.transactions.length} movimientos. Tus datos actuales se reemplazarán.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Reemplazar',
            style: 'destructive',
            onPress: () => {
              restoreBackup(active.db, backup, active.userId);
              refreshSyncInfo();
              void queryClient.invalidateQueries();
              void syncNow();
            },
          },
        ],
      );
    } catch (e) {
      setError(
        e instanceof BackupError || e instanceof Error ? e.message : 'No pudimos leer la copia.',
      );
    }
  };

  const deleteAccount = async () => {
    setError(null);
    try {
      await getRepositories().settings.deleteAccount();
      useSessionStore.getState().setSession(null);
      queryClient.clear();
      router.replace('/(auth)/welcome');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos eliminar tu cuenta.');
    }
  };

  // Confirmación en dos pasos.
  const confirmDelete = () =>
    Alert.alert('¿Eliminar tu cuenta?', 'Se borrarán tu cuenta y todos tus datos.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Continuar',
        style: 'destructive',
        onPress: () =>
          Alert.alert(
            'Esta acción no se puede deshacer',
            'Perderás tus cuentas, movimientos, suscripciones y objetivos para siempre.',
            [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Eliminar cuenta',
                style: 'destructive',
                onPress: () => void deleteAccount(),
              },
            ],
          ),
      },
    ]);

  return (
    <Screen scroll tabBar>
      <ScreenHeader title="Privacidad" onBack={() => goBackOr(router, '/(tabs)/settings')} />
      <Content style={styles.body}>
        <DetailIntro
          icon="lock"
          description="Controla la información y los permisos de tu cuenta."
        />
        <View style={styles.section}>
          <SectionTitle size="large">Tus datos</SectionTitle>
          <SettingsGroup>
            <SettingsRow
              icon="shield-check"
              title="Permisos de datos"
              subtitle="Gestiona el acceso a tus datos"
              onPress={() => setSheet('permissions')}
            />
            <SettingsRow
              icon="download"
              title="Descargar movimientos"
              subtitle="Obtén tus movimientos en Excel"
              onPress={() => setSheet('export')}
            />
            <SettingsRow
              icon="trash-2"
              title="Eliminar cuenta"
              subtitle="Elimina tu cuenta y tus datos"
              destructive
              onPress={confirmDelete}
            />
          </SettingsGroup>
          {error ? <InlineMessage>{error}</InlineMessage> : null}
        </View>
        {local ? (
          <View style={styles.section}>
            <SectionTitle size="large">Respaldo</SectionTitle>
            <SettingsGroup>
              <SettingsRow
                icon="cloud"
                title="Respaldo en la nube"
                subtitle={syncSubtitle(sync)}
                onPress={() => void syncNow()}
              />
              <SettingsRow
                icon="upload"
                title="Exportar copia"
                subtitle="Guarda todos tus datos en un archivo"
                onPress={() => void exportCopy()}
              />
              <SettingsRow
                icon="download"
                title="Importar copia"
                subtitle="Restaura tus datos desde un archivo"
                onPress={() => void importCopy()}
              />
            </SettingsGroup>
          </View>
        ) : null}
        <View style={styles.section}>
          <SectionTitle size="large">Legal</SectionTitle>
          <SettingsGroup>
            <SettingsRow
              icon="file-lock-2"
              title="Política de privacidad"
              onPress={() => router.push('/(tabs)/settings/privacy-policy')}
            />
            <SettingsRow
              icon="file-text"
              title="Términos de uso"
              onPress={() => router.push('/(tabs)/settings/terms')}
            />
          </SettingsGroup>
        </View>
      </Content>

      <InfoSheet
        visible={sheet === 'permissions'}
        title="Permisos de datos"
        onClose={() => setSheet(null)}
      >
        <Text variant="description">Pigxel guarda únicamente la información que tú registras:</Text>
        {DATA_LIST.map((line) => (
          <Text key={line} variant="description">
            {`•  ${line}`}
          </Text>
        ))}
        <Text variant="description">
          Tus datos están protegidos por usuario: solo tú puedes verlos y modificarlos. Puedes
          descargar tus movimientos o eliminar tu cuenta cuando quieras.
        </Text>
      </InfoSheet>
      <ExportSheet visible={sheet === 'export'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 24, gap: 24 },
  section: { gap: 10 },
});
