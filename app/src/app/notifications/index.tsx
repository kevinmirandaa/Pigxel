// design-spec: app-screens/notificaciones.png · screens/notificaciones.png
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Card,
  Content,
  EmojiBadge,
  EmptyState,
  Pressable,
  Screen,
  ScreenHeader,
  Text,
  layout,
  useColors,
} from '@/design-system';
import {
  THRESHOLD_TEXT,
  dueText,
  useInbox,
  useMarkInboxSeen,
  type InboxItem,
} from '@/features/notifications';
import { formatCurrency } from '@/lib/formatCurrency';

/**
 * Bandeja de avisos, DERIVADA de los datos: suscripciones que se cobran hoy (o vencidas) con "Pagar", y objetivos
 * que cruzaron un umbral. Al abrirla, los umbrales de objetivos quedan como vistos (el punto de la campana se apaga).
 */
export default function NotificationsScreen() {
  const colors = useColors();
  const router = useRouter();
  const { items, isLoading } = useInbox();
  const markSeen = useMarkInboxSeen();

  // Los umbrales se marcan como vistos al SALIR de la pantalla, para que no desaparezcan mientras se leen.
  useEffect(() => () => void markSeen(items), [items, markSeen]);

  return (
    <Screen scroll={items.length > 0}>
      <ScreenHeader title="Notificaciones" onBack={() => goBackOr(router, '/(tabs)')} />
      <Content style={items.length > 0 ? styles.list : styles.center}>
        {isLoading ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState
              title="Sin notificaciones"
              description="Ahora mismo no tienes ninguna notificación. Puedes volver más tarde para revisar tu bandeja."
            />
          </View>
        ) : (
          items.map((item) => (
            <Row
              key={item.id}
              item={item}
              onOpen={() =>
                router.push({ pathname: '/notifications/[id]', params: { id: item.id } })
              }
            />
          ))
        )}
      </Content>
    </Screen>
  );
}

/** Las notificaciones llevan una campana; el detalle (y el botón Pagar) están dentro de cada una. */
const BELL = '🔔';

function Row({ item, onOpen }: { item: InboxItem; onOpen: () => void }) {
  const title = item.kind === 'subscription' ? item.subscription.name : item.goal.name;
  const subtitle =
    item.kind === 'subscription'
      ? `${dueText(item.overdueDays)} · ${formatCurrency(item.subscription.cost)}`
      : `${THRESHOLD_TEXT[item.threshold]} · ${item.threshold} %`;
  return (
    <Pressable
      haptic={false}
      onPress={onOpen}
      accessibilityLabel={`${title}. ${subtitle}`}
      style={styles.stretch}
    >
      <Card style={styles.row}>
        <EmojiBadge emoji={BELL} size={layout.emojiSize} />
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  empty: { marginBottom: 120 },
  list: { marginTop: 24, gap: 12 },
  stretch: { alignSelf: 'stretch' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: layout.card.height,
  },
  text: { flex: 1, gap: 2 },
});
