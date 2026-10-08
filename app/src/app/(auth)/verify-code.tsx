// design-spec: app-screens/auth-codigo-verificacion.png · screens/auth-codigo-verificacion.png
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { goBackOr } from '@/core/navigation';
import {
  AuthHeader,
  Content,
  FooterLink,
  InlineMessage,
  OtpField,
  PrimaryButton,
  Screen,
} from '@/design-system';
import {
  CODE_TITLE,
  RESENT_MESSAGE,
  afterVerify,
  backRoute,
  codeSubtitle,
  parsePurpose,
  useResendCode,
  useResendTimer,
  useVerifyOtp,
} from '@/features/auth';
import { isOtpComplete } from '@/lib/otp';
import { useSessionStore } from '@/stores';

/**
 * Pantalla del código de 6 dígitos del correo. Un solo componente para los tres propósitos (`?purpose=`):
 * `signup` (tras Crear cuenta), `login` (tras comprobar la contraseña) y `recovery` (recuperar contraseña).
 * Con registro e inicio de sesión, la sesión nace SOLO aquí, al verificar el código; si el usuario sale a medias
 * no queda ninguna sesión. En modo mock el código válido es 123456.
 */
export default function VerifyCodeScreen() {
  const router = useRouter();
  const { email = '', purpose: rawPurpose } = useLocalSearchParams<{
    email?: string;
    purpose?: string;
  }>();
  const purpose = parsePurpose(rawPurpose);
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const verify = useVerifyOtp();
  const resend = useResendCode();
  const timer = useResendTimer();

  const submit = () => {
    if (!isOtpComplete(code)) return;
    verify.mutate(
      { email, code, purpose },
      {
        // Deja ver la franja de éxito un instante antes de continuar.
        onSuccess: (session) => {
          const next = afterVerify(purpose);
          setTimeout(() => {
            if (next.kind === 'route') router.replace(next.href as never);
            else if (session) useSessionStore.getState().setSession(session);
          }, 800);
        },
        onError: () => setFailedCode(code),
      },
    );
  };
  const onResend = () => {
    resend.mutate(
      { email, purpose },
      {
        onSuccess: () => {
          timer.restart();
          setCode('');
          setResent(true);
        },
      },
    );
  };

  return (
    <Screen background="auth" scroll avoidKeyboard>
      <AuthHeader
        title={CODE_TITLE}
        subtitle={codeSubtitle(email)}
        onBack={() => goBackOr(router, backRoute(purpose) as never)}
      />
      <Content style={styles.form}>
        <OtpField
          value={code}
          onChange={setCode}
          autoFocus
          onComplete={() => undefined}
          status={
            verify.isSuccess
              ? 'success'
              : verify.isError && code !== '' && code === failedCode
                ? 'error'
                : 'idle'
          }
          onErrorAnimationEnd={() => setCode('')}
        />
        <FooterLink
          prefix="¿No recibiste el código?"
          action={timer.canResend ? 'Reenviar código' : `Reenviar en ${timer.label}`}
          actionEnabled={timer.canResend && !resend.isPending}
          onPress={onResend}
        />
        {resent && !resend.error ? (
          <InlineMessage tone="success">{RESENT_MESSAGE}</InlineMessage>
        ) : null}
        {resend.error ? <InlineMessage>{resend.error.message}</InlineMessage> : null}
        <View style={styles.action}>
          <PrimaryButton
            label="Continuar"
            loading={verify.isPending}
            disabled={!isOtpComplete(code)}
            onPress={submit}
          />
          {verify.error ? <InlineMessage>{verify.error.message}</InlineMessage> : null}
        </View>
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 32, gap: 16 },
  action: { marginTop: 16, gap: 12 },
});
