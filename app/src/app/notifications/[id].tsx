import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Card,
  Content,
  EmojiBadge,
  EmptyState,
  PrimaryButton,
  Screen,
  ScreenHeader,
  Text,
  useColors,
  type Colors,
} from '@/design-system';
import {
  THRESHOLD_TEXT,
  dueText,
  useInbox,
  useMarkInboxSeen,
  type InboxItem,
} from '@/features/notifications';
import { PLAN_LABEL } from '@/features/subscriptions';
import { formatShortDate } from '@/lib/dates';
import { formatCurrency } from '@/lib/formatCurrency';
import { parseLocalDate } from '@/lib/planPeriod';

/**
 * Detalle de una notificación. En las de suscripción aparece el botón "Pagar" (abre un gasto con el nombre y el
 * costo, y obliga a elegir la cuenta); no se cobra nada automáticamente.
 */
export default function NotificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { items, isLoading } = useInbox();
  const markSeen = useMarkInboxSeen();
  const item = items.find((i) => i.id === id);

  const pay = (it: Extract<InboxItem, { kind: 'subscription' }>) =>
    router.push({
      pathname: '/add/expense',
      params: {
        subscriptionId: it.subscription.id,
        title: it.subscription.name,
        amount: String(it.subscription.cost),
        icon: it.subscription.icon,
      },
    });

  return (
    <Screen scroll>
      <ScreenHeader title="Notificación" onBack={() => goBackOr(router, '/notifications')} />
      <Content style={styles.body}>
        {isLoading ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : !item ? (
          <EmptyState
            title="Esta notificación ya no está disponible"
            description="Puede que ya la hayas atendido."
          />
        ) : (
          <>
            <View style={styles.hero}>
              <EmojiBadge emoji="🔔" size={56} />
              <Text variant="heading" style={styles.center}>
                {item.kind === 'subscription'
                  ? `Hoy se cobra «${item.subscription.name}»`
                  : `${item.goal.name}: ${THRESHOLD_TEXT[item.threshold]}`}
              </Text>
              <Text variant="description" tone="secondary" style={styles.center}>
                {item.kind === 'subscription'
                  ? dueText(item.overdueDays)
                  : `Llevas el ${item.threshold} % de tu meta`}
              </Text>
            </View>

            <Card style={styles.card}>
              {item.kind === 'subscription' ? (
                <>
                  <Line label="Suscripción" value={item.subscription.name} />
                  <Line label="Costo" value={formatCurrency(item.subscription.cost)} />
                  <Line label="Plan" value={PLAN_LABEL[item.subscription.plan]} />
                  <Line
                    label="Fecha de cobro"
                    value={formatShortDate(parseLocalDate(item.subscription.nextChargeAt))}
                    last
                  />
                </>
              ) : (
                <>
                  <Line label="Objetivo" value={item.goal.name} />
                  <Line label="Ahorrado" value={formatCurrency(item.goal.currentAmount)} />
                  <Line label="Meta" value={formatCurrency(item.goal.targetAmount)} />
                  <Line label="Avance" value={`${item.threshold} %`} last />
                </>
              )}
            </Card>

            {item.kind === 'subscription' ? (
              <>
                <Text variant="description" tone="secondary" style={styles.center}>
                  Las suscripciones no se cobran automáticamente. Al pagar se registra un gasto en
                  la cuenta que elijas.
                </Text>
                <PrimaryButton
                  label="Pagar"
                  withArrow={false}
                  accessibilityLabel={`Pagar ${item.subscription.name}`}
                  onPress={() => pay(item)}
                />
              </>
            ) : (
              <PrimaryButton
                label="Listo"
                withArrow={false}
                onPress={() => {
                  void markSeen(items);
                  goBackOr(router, '/notifications');
                }}
              />
            )}
          </>
        )}
      </Content>
    </Screen>
  );
}

function Line({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.line, last ? null : styles.lineDivider]}>
      <Text variant="description" tone="secondary">
        {label}
      </Text>
      <Text variant="bodyStrong" numberOfLines={1} style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (colors: Colors) =>
  StyleSheet.create({
    body: { marginTop: 24, gap: 20 },
    hero: { alignItems: 'center', gap: 10 },
    center: { textAlign: 'center' },
    card: { paddingHorizontal: 18 },
    line: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
    },
    lineDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
    value: { flexShrink: 1, textAlign: 'right' },
  });
