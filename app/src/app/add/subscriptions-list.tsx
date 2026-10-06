// Añadida en v1.0.1 (no existe en el Figma): lista de solo lectura del menú Agregar, hermana de accounts-list.
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  EmptyState,
  GlassButton,
  InlineMessage,
  Screen,
  ScreenHeader,
  SubscriptionCard,
  SwipeRow,
  colors,
} from '@/design-system';
import { useDeleteItem } from '@/features/deletion';
import { PLAN_LABEL, useSubscriptions } from '@/features/subscriptions';
import { formatShortDate } from '@/lib/dates';
import { formatCurrency } from '@/lib/formatCurrency';
import { parseLocalDate } from '@/lib/planPeriod';
import { useCurrency } from '@/stores';

export default function SubscriptionsListScreen() {
  const router = useRouter();
  const subscriptions = useSubscriptions();
  const del = useDeleteItem('subscription');
  useCurrency();
  return (
    <Screen scroll>
      <ScreenHeader
        title="Suscripciones"
        onBack={() => goBackOr(router, '/add')}
        right={
          <GlassButton
            icon="plus"
            accessibilityLabel="Agregar suscripción"
            onPress={() => router.push('/add/subscription')}
          />
        }
      />
      <Content style={styles.list}>
        {subscriptions.isPending ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : subscriptions.isError ? (
          <InlineMessage>No pudimos cargar tus suscripciones. Inténtalo de nuevo.</InlineMessage>
        ) : subscriptions.data.length === 0 ? (
          <EmptyState
            icon="credit-card"
            title="Aún no tienes suscripciones"
            description="Usa + para agregar una."
          />
        ) : (
          subscriptions.data.map((s) => (
            <SwipeRow
              key={s.id}
              accessibilityLabel={`Suscripción ${s.name}`}
              confirm={() => del.confirm(s.id, s.name)}
              onDelete={() => del.remove(s.id)}
            >
              <SubscriptionCard
                emoji={s.icon}
                name={s.name}
                cost={formatCurrency(s.cost)}
                plan={PLAN_LABEL[s.plan]}
                nextDate={`Próxima fecha: ${formatShortDate(parseLocalDate(s.nextChargeAt))}`}
                inactive={s.status === 'inactive'}
              />
            </SwipeRow>
          ))
        )}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { marginTop: 28, gap: 12 } });
