// Añadida en v1.0.1 (no existe en el Figma): lista de solo lectura del menú Agregar, hermana de accounts-list.
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  EmptyState,
  GlassButton,
  GoalCard,
  InlineMessage,
  Screen,
  SwipeRow,
  ScreenHeader,
  colors,
} from '@/design-system';
import { useDeleteItem } from '@/features/deletion';
import { useGoals } from '@/features/goals';
import { formatCurrency } from '@/lib/formatCurrency';
import { useCurrency } from '@/stores';

export default function GoalsListScreen() {
  const router = useRouter();
  const goals = useGoals();
  const del = useDeleteItem('goal');
  useCurrency();
  return (
    <Screen scroll>
      <ScreenHeader
        title="Objetivos"
        onBack={() => goBackOr(router, '/add')}
        right={
          <GlassButton
            icon="plus"
            accessibilityLabel="Agregar objetivo"
            onPress={() => router.push('/add/goal')}
          />
        }
      />
      <Content style={styles.list}>
        {goals.isPending ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : goals.isError ? (
          <InlineMessage>No pudimos cargar tus objetivos. Inténtalo de nuevo.</InlineMessage>
        ) : goals.data.length === 0 ? (
          <EmptyState
            icon="target"
            title="Aún no tienes objetivos"
            description="Usa + para agregar uno."
          />
        ) : (
          goals.data.map((g) => (
            <SwipeRow
              key={g.id}
              accessibilityLabel={`Objetivo ${g.name}`}
              confirm={() => del.confirm(g.id, g.name)}
              onDelete={() => del.remove(g.id)}
            >
              <GoalCard
                emoji={g.icon}
                name={g.name}
                saved={formatCurrency(g.currentAmount)}
                target={formatCurrency(g.targetAmount)}
                percent={g.progressPercent}
              />
            </SwipeRow>
          ))
        )}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { marginTop: 28, gap: 12 } });
