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
  GlassButton,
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
          items.map((item) => <Row key={item.id} item={item} onPay={pay(router)} />)
        )}
      </Content>
    </Screen>
  );
}

type Router = ReturnType<typeof useRouter>;

const pay = (router: Router) => (item: Extract<InboxItem, { kind: 'subscription' }>) =>
  router.push({
    pathname: '/add/expense',
    params: {
      subscriptionId: item.subscription.id,
      title: item.subscription.name,
      amount: String(item.subscription.cost),
      icon: item.subscription.icon,
    },
  });

function Row({
  item,
  onPay,
}: {
  item: InboxItem;
  onPay: (item: Extract<InboxItem, { kind: 'subscription' }>) => void;
}) {
  if (item.kind === 'subscription') {
    const s = item.subscription;
    return (
      <Card style={styles.row}>
        <EmojiBadge emoji={s.icon} size={layout.emojiSize} />
        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {s.name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {`${dueText(item.overdueDays)} · ${formatCurrency(s.cost)}`}
          </Text>
        </View>
        <GlassButton
          label="Pagar"
          accessibilityLabel={`Pagar ${s.name}`}
          width={96}
          onPress={() => onPay(item)}
        />
      </Card>
    );
  }
  return (
    <Card style={styles.row}>
      <EmojiBadge emoji={item.goal.icon} size={layout.emojiSize} />
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {item.goal.name}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {`${THRESHOLD_TEXT[item.threshold]} · ${item.threshold} %`}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  empty: { marginBottom: 120 },
  list: { gap: 8 },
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
