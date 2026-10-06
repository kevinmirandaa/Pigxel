// design-spec: app-screens/add-lista-categorias.png · screens/add-lista-categorias.png
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  EmptyState,
  GlassButton,
  InlineMessage,
  ListRow,
  SwipeRow,
  Screen,
  ScreenHeader,
  colors,
} from '@/design-system';
import { useCategories } from '@/features/categories';
import { useDeleteItem } from '@/features/deletion';

export default function CategoriesListScreen() {
  const router = useRouter();
  const categories = useCategories();
  const del = useDeleteItem('category');
  return (
    <Screen scroll>
      <ScreenHeader
        title="Categorías"
        onBack={() => goBackOr(router, '/add')}
        right={
          <GlassButton
            icon="plus"
            accessibilityLabel="Agregar categoría"
            onPress={() => router.push('/add/category')}
          />
        }
      />
      <Content style={styles.list}>
        {categories.isPending ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : categories.isError ? (
          <InlineMessage>No pudimos cargar tus categorías. Inténtalo de nuevo.</InlineMessage>
        ) : categories.data.length === 0 ? (
          <EmptyState
            icon="notebook-text"
            title="Aún no tienes categorías"
            actionLabel="Agregar categoría"
            onAction={() => router.push('/add/category')}
          />
        ) : (
          categories.data.map((c) => (
            <SwipeRow
              key={c.id}
              accessibilityLabel={`Categoría ${c.name}`}
              confirm={() => del.confirm(c.id, c.name)}
              onDelete={() => del.remove(c.id)}
            >
              <ListRow emoji={c.icon} title={c.name} />
            </SwipeRow>
          ))
        )}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { marginTop: 28, gap: 8 } });
