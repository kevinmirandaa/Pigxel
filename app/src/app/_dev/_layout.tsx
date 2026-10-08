import { Redirect, Stack } from 'expo-router';

/** Galería y herramientas de revisión: solo existen en desarrollo; en la app instalada se redirige al inicio. */
export default function DevLayout() {
  if (!__DEV__) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
