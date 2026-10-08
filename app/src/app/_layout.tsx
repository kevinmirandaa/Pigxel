import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import * as SystemUI from 'expo-system-ui';

import { env } from '@/core/config/env';
import { ErrorScreen } from '@/core/ErrorScreen';
import { AppProviders } from '@/core/providers/AppProviders';
import { useSyncStore } from '@/data/local/sync/store';
import { BootstrapScreen } from '@/features/sync';
import { getRepositories } from '@/data';
import { useAppFonts, useColorSchemeName, useColors } from '@/design-system';
import { selectIsAuthenticated, usePreferencesHydrated, useSessionStore } from '@/stores';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const fontsReady = useAppFonts();
  const themeReady = usePreferencesHydrated();
  const colors = useColors();
  const scheme = useColorSchemeName();
  const status = useSessionStore((s) => s.status);
  const setSession = useSessionStore((s) => s.setSession);
  const signedIn = useSessionStore(selectIsAuthenticated);
  const dataReady = useSyncStore((s) => s.ready);

  useEffect(() => {
    const { auth } = getRepositories();
    void auth.getSession().then(setSession);
    return auth.onAuthStateChange(setSession);
  }, [setSession]);

  // Tema de navegación con los colores de la app: así las transiciones entre pantallas no muestran bordes ni destellos
  // de otro color (sobre todo en oscuro, donde el fondo por defecto de la navegación es claro).
  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.bg,
        card: colors.bg,
        border: colors.bg,
        text: colors.textPrimary,
      },
    };
  }, [scheme, colors.bg, colors.textPrimary]);

  // Color de fondo de la ventana nativa (lo que se ve detrás de las pantallas al animarlas).
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);

  const ready = fontsReady && themeReady && status !== 'loading';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  // Datos locales: la primera vez en este teléfono se descargan antes de mostrar la app.
  if (env.dataSource === 'local' && signedIn && !dataReady) return <BootstrapScreen />;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" />
          <Stack.Screen name="consult" />
          <Stack.Screen name="notifications" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}

/** Si algo se rompe, en vez de una pantalla en blanco se muestra un mensaje amable con "Reintentar". */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ErrorScreen onRetry={retry} />;
}
