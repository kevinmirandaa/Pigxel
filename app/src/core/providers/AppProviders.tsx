import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NotificationSync } from '@/features/notifications';
import { ThemeProvider } from '@/design-system';
import { AppearanceSync, CurrencySync } from '@/features/settings';
import { usePreferencesStore } from '@/stores/preferences';

/** Tema de la app: preferencia local (Claro / Oscuro / Sistema) + esquema del sistema. */
function AppThemeProvider({ children }: { children: ReactNode }) {
  const appearance = usePreferencesStore((s) => s.appearance);
  return <ThemeProvider preference={appearance}>{children}</ThemeProvider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppThemeProvider>
          <QueryClientProvider client={queryClient}>
            <CurrencySync />
            <AppearanceSync />
            <NotificationSync />
            {children}
          </QueryClientProvider>
        </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
