import { Stack } from 'expo-router';

import { useColors } from '@/design-system';

export default function NotificationsLayout() {
  const colors = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}
