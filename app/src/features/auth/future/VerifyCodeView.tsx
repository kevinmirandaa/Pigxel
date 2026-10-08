/**
 * Pantalla del código de 6 dígitos (auth-codigo-verificacion), GUARDADA PARA EL FUTURO: hoy la app no usa código (crear
 * cuenta e iniciar sesión entran directo). Es solo la parte visual y su movimiento (`OtpField`), sin datos: quien la use
 * le pasa qué hacer al verificar y al reenviar. Ver docs/futuro-otp.md para reactivarla.
 */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AuthHeader,
  Content,
  FooterLink,
  InlineMessage,
  OtpField,
  PrimaryButton,
  Screen,
} from '@/design-system';
import { RESEND_SECONDS, countdownEnd, formatCountdown, remainingSeconds } from '@/lib/countdown';
import { isOtpComplete } from '@/lib/otp';

import { CODE_TITLE, RESENT_MESSAGE, codeSubtitle } from './otpText';

/** Cuenta regresiva del reenvío (60 → 0), calculada con el reloj (sobrevive a segundo plano). */
export function useResendTimer(seconds: number = RESEND_SECONDS) {
  const [endAt, setEndAt] = useState(() => countdownEnd(Date.now(), seconds));
  const [now, setNow] = useState(() => Date.now());
  const remaining = remainingSeconds(endAt, now);

  useEffect(() => {
    if (remaining === 0) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [remaining]);

  const restart = useCallback(() => {
    const t = Date.now();
    setNow(t);
    setEndAt(countdownEnd(t, seconds));
  }, [seconds]);

  return { remaining, canResend: remaining === 0, label: formatCountdown(remaining), restart };
}

export interface VerifyCodeViewProps {
  email: string;
  onBack: () => void;
  /** Verifica el código; debe rechazar con un `Error` (mensaje en español) si es incorrecto. */
  onVerify: (code: string) => Promise<void>;
  /** Reenvía el código; rechaza con `Error` si falla. */
  onResend: () => Promise<void>;
}

export function VerifyCodeView({ email, onBack, onVerify, onResend }: VerifyCodeViewProps) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle');
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const timer = useResendTimer();

  const submit = async () => {
    if (!isOtpComplete(code)) return;
    setState('verifying');
    setError(null);
    try {
      await onVerify(code);
      setState('success');
    } catch (e) {
      setFailedCode(code);
      setError(e instanceof Error ? e.message : 'Código incorrecto.');
      setState('error');
    }
  };
  const resend = async () => {
    setResending(true);
    setResendError(null);
    try {
      await onResend();
      timer.restart();
      setCode('');
      setResent(true);
    } catch (e) {
      setResendError(e instanceof Error ? e.message : 'No pudimos reenviar el código.');
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen background="auth" scroll avoidKeyboard>
      <AuthHeader title={CODE_TITLE} subtitle={codeSubtitle(email)} onBack={onBack} />
      <Content style={styles.form}>
        <OtpField
          value={code}
          onChange={setCode}
          autoFocus
          onComplete={() => undefined}
          status={
            state === 'success'
              ? 'success'
              : state === 'error' && code !== '' && code === failedCode
                ? 'error'
                : 'idle'
          }
          onErrorAnimationEnd={() => setCode('')}
        />
        <FooterLink
          prefix="¿No recibiste el código?"
          action={timer.canResend ? 'Reenviar código' : `Reenviar en ${timer.label}`}
          actionEnabled={timer.canResend && !resending}
          onPress={() => void resend()}
        />
        {resent && !resendError ? (
          <InlineMessage tone="success">{RESENT_MESSAGE}</InlineMessage>
        ) : null}
        {resendError ? <InlineMessage>{resendError}</InlineMessage> : null}
        <View style={styles.action}>
          <PrimaryButton
            label="Continuar"
            loading={state === 'verifying'}
            disabled={!isOtpComplete(code)}
            onPress={() => void submit()}
          />
          {error ? <InlineMessage>{error}</InlineMessage> : null}
        </View>
      </Content>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { marginTop: 32, gap: 16 },
  action: { marginTop: 16, gap: 12 },
});
