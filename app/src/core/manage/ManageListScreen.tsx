import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  EmptyState,
  GlassButton,
  InlineMessage,
  ListRow,
  Screen,
  ScreenHeader,
  SwipeRow,
  Text,
  type LucideName,
  useColors,
} from '@/design-system';
import type { Emoji } from '@/data';
import { useDeleteItem, type DeleteKind } from '@/features/deletion';

export interface ManageItem {
  id: string;
  name: string;
  emoji: Emoji;
  subtitle?: string;
  trailing?: string;
}

interface Props {
  title: string;
  description: string;
  /** Singular en minúscula para los textos ("cuenta"). */
  noun: string;
  /** "una" / "uno" para "Usa + para agregar …". */
  article: 'una' | 'uno';
  kind: DeleteKind;
  addHref: Href;
  emptyIcon: LucideName;
  items: ManageItem[] | undefined;
  isPending: boolean;
  isError: boolean;
  /** Tocar una fila (p. ej. "Abonar" en objetivos). */
  onItemPress?: (id: string) => void;
}

/**
 * Pantalla de gestión (Ajustes › Cuentas, Categorías, Suscripciones, Objetivos): TODAS iguales. Cabecera con
 * "+", una descripción mínima y tarjetas separadas (una por elemento) que se pueden deslizar para eliminar.
 */
export function ManageListScreen({
  title,
  description,
  noun,
  article,
  kind,
  addHref,
  emptyIcon,
  items,
  isPending,
  isError,
  onItemPress,
}: Props) {
  const colors = useColors();
  const router = useRouter();
  const del = useDeleteItem(kind);
  return (
    <Screen scroll tabBar>
      <ScreenHeader
        title={title}
        onBack={() => goBackOr(router, '/(tabs)/settings')}
        right={
          <GlassButton
            icon="plus"
            accessibilityLabel={`Agregar ${noun}`}
            onPress={() => router.push(addHref)}
          />
        }
      />
      <Content style={styles.body}>
        <Text variant="description" tone="secondary" style={styles.description}>
          {description}
        </Text>
        {isPending ? (
          <ActivityIndicator color={colors.textSecondary} />
        ) : isError || !items ? (
          <InlineMessage>No pudimos cargar tus datos. Inténtalo de nuevo.</InlineMessage>
        ) : items.length === 0 ? (
          <EmptyState
            icon={emptyIcon}
            title={`Aún no tienes ${title.toLowerCase()}`}
            description={`Usa + para agregar ${article} ${noun}.`}
          />
        ) : (
          <View style={styles.list}>
            {items.map((item) => (
              <SwipeRow
                key={item.id}
                accessibilityLabel={`${title.slice(0, -1)} ${item.name}`}
                confirm={() => del.confirm(item.id, item.name)}
                onDelete={() => del.remove(item.id)}
              >
                <ListRow
                  emoji={item.emoji}
                  title={item.name}
                  subtitle={item.subtitle}
                  trailing={item.trailing}
                  onPress={onItemPress ? () => onItemPress(item.id) : undefined}
                />
              </SwipeRow>
            ))}
          </View>
        )}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 24, gap: 20 },
  description: { textAlign: 'center' },
  list: { gap: 12 },
});
