// design-spec: app-screens/add-menu.png · screens/add-menu.png
import { useRouter, type Href } from 'expo-router';
import { StyleSheet } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  AddMenuRow,
  Content,
  Screen,
  ScreenHeader,
  useColors,
  type LucideName,
} from '@/design-system';

interface Item {
  title: string;
  icon: LucideName;
  tint: 'addPiggy' | 'addNotebook' | 'addCard' | 'expense';
  form: Href;
  addLabel: string;
}

const ITEMS: Item[] = [
  {
    title: 'Cuenta',
    icon: 'piggy-bank',
    tint: 'addPiggy',
    form: '/add/account',
    addLabel: 'Agregar cuenta',
  },
  {
    title: 'Categoría',
    icon: 'notebook-text',
    tint: 'addNotebook',
    form: '/add/category',
    addLabel: 'Agregar categoría',
  },
  {
    title: 'Suscripción',
    icon: 'credit-card',
    tint: 'addCard',
    form: '/add/subscription',
    addLabel: 'Agregar suscripción',
  },
  {
    title: 'Objetivo',
    icon: 'target',
    tint: 'expense',
    form: '/add/goal',
    addLabel: 'Agregar objetivo',
  },
];

/** Menú Agregar: solo para CREAR. Tocar una fila abre su formulario; las listas viven en Ajustes. */
export default function AddMenuScreen() {
  const router = useRouter();
  const colors = useColors();
  return (
    <Screen scroll>
      <ScreenHeader title="Agregar" onBack={() => goBackOr(router, '/(tabs)')} />
      <Content style={styles.list}>
        {ITEMS.map((item) => (
          <AddMenuRow
            key={item.title}
            title={item.title}
            icon={item.icon}
            tint={colors[item.tint]}
            addLabel={item.addLabel}
            onPress={() => router.push(item.form)}
          />
        ))}
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { marginTop: 24, gap: 12 } });
