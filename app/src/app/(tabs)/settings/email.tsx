// design-spec: app-screens/ajustes-correo.png · screens/ajustes-correo.png
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  Content,
  DetailIntro,
  FormSheet,
  InlineMessage,
  PillInput,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionTitle,
  SettingsGroup,
  SettingsRow,
  Text,
} from '@/design-system';
import { changeEmailSchema, useProfile, useUpdateProfile } from '@/features/settings';

export default function EmailScreen() {
  const router = useRouter();
  const profile = useProfile();
  const updateProfile = useUpdateProfile();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = () => {
    const parsed = changeEmailSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Correo inválido');
      return;
    }
    updateProfile.mutate({ email: parsed.data.email }, { onSuccess: () => setSent(true) });
  };
  const close = () => {
    setOpen(false);
    setSent(false);
    setEmail('');
    setError(null);
    updateProfile.reset();
  };

  return (
    <Screen scroll tabBar>
      <ScreenHeader
        title="Correo electrónico"
        onBack={() => goBackOr(router, '/(tabs)/settings')}
      />
      <Content style={styles.body}>
        <View style={styles.intro}>
          <DetailIntro
            icon="mail"
            title={profile.data?.email ?? ' '}
            description="Este es tu correo electrónico principal."
          />
        </View>

        <View style={styles.section}>
          <SectionTitle size="large">Correo actual</SectionTitle>
          <SettingsGroup>
            <SettingsRow
              icon="mail"
              title="Cambiar correo electrónico"
              onPress={() => {
                updateProfile.reset();
                setOpen(true);
              }}
            />
          </SettingsGroup>
          <Text variant="description" tone="secondary">
            Con este correo inicias sesión en este teléfono. No se envía a ningún servidor.
          </Text>
        </View>
      </Content>

      <FormSheet visible={open} title="Cambiar correo electrónico" onClose={close}>
        {sent ? (
          <>
            <InlineMessage tone="success">Correo actualizado</InlineMessage>
            <PrimaryButton label="Listo" withArrow={false} onPress={close} />
          </>
        ) : (
          <>
            <PillInput
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              placeholder="Nuevo correo electrónico"
              leftIcon="mail"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              autoFocus
              error={error ?? undefined}
              returnKeyType="done"
              onSubmitEditing={submit}
            />
            <PrimaryButton
              label="Cambiar correo"
              loading={updateProfile.isPending}
              onPress={submit}
            />
            {updateProfile.error ? (
              <InlineMessage>{updateProfile.error.message}</InlineMessage>
            ) : null}
          </>
        )}
      </FormSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 24, gap: 28 },
  intro: { alignItems: 'center' },
  section: { gap: 10 },
});
