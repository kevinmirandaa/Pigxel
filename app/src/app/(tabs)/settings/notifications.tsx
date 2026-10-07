// design-spec: app-screens/ajustes-notificaciones.png · screens/ajustes-notificaciones.png
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  DetailIntro,
  InlineMessage,
  Screen,
  ScreenHeader,
  SettingsGroup,
  SettingsRow,
  Text,
  type LucideName,
} from '@/design-system';
import { requestNotificationPermission } from '@/features/notifications';
import {
  NOTIFICATION_ITEMS,
  useSettings,
  useUpdateSettings,
  withNotificationPref,
} from '@/features/settings';

/**
 * Avisos de Pigxel (solo notificaciones locales; no hay push remoto). El permiso del sistema se pide la primera
 * vez que se enciende un interruptor, no al abrir la app.
 */
export default function NotificationSettingsScreen() {
  const router = useRouter();
  const settings = useSettings();
  const update = useUpdateSettings();
  const prefs = settings.data?.notifications;
  const [denied, setDenied] = useState(false);

  const change = async (key: 'subscriptions' | 'goals', value: boolean) => {
    if (!prefs) return;
    if (value) {
      const result = await requestNotificationPermission();
      if (result === 'denied') {
        setDenied(true);
        return;
      }
    }
    setDenied(false);
    update.mutate({ notifications: withNotificationPref(prefs, key, value) });
  };

  return (
    <Screen scroll tabBar>
      <ScreenHeader title="Notificaciones" onBack={() => goBackOr(router, '/(tabs)/settings')} />
      <Content style={styles.body}>
        <DetailIntro icon="bell" description="Elige los avisos que quieres recibir de Pigxel." />
        <SettingsGroup>
          {NOTIFICATION_ITEMS.map((item) => (
            <SettingsRow
              key={item.key}
              icon={item.icon as LucideName}
              title={item.title}
              subtitle={item.subtitle}
              trailing="none"
              toggle={{
                value: prefs?.[item.key as 'subscriptions' | 'goals'] ?? false,
                onChange: (value) => void change(item.key as 'subscriptions' | 'goals', value),
              }}
            />
          ))}
        </SettingsGroup>
        {denied ? (
          <InlineMessage>
            Pigxel no tiene permiso para enviarte avisos. Actívalo en Ajustes del iPhone ›
            Notificaciones.
          </InlineMessage>
        ) : null}
        {denied ? (
          <Text
            variant="description"
            style={styles.link}
            accessibilityRole="link"
            onPress={() => void Linking.openSettings()}
          >
            Abrir Ajustes del iPhone
          </Text>
        ) : null}
        {update.error ? <InlineMessage>{update.error.message}</InlineMessage> : null}
        <Text variant="description" tone="secondary">
          Las suscripciones nunca se cobran solas: el día de cobro te avisamos y tú decides cuándo
          pagarla. Los avisos de objetivos llegan al alcanzar el 50, 75, 90 y 100 % de tu meta.
        </Text>
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 24, gap: 16 },
  link: { textDecorationLine: 'underline' },
});
