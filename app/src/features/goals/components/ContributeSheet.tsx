import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { FormSheet, InlineMessage, PillInput, PrimaryButton, Text } from '@/design-system';
import type { Goal } from '@/data';
import { useContributeToGoal } from '@/features/notifications';
import { formatAmountInput, parseAmountInput, sanitizeAmountDigits } from '@/lib/amountInput';
import { formatCurrency } from '@/lib/formatCurrency';

import { goalPercent } from '../../notifications/thresholds';

/**
 * Hoja "Abonar a «Nombre»": suma un monto al ahorro del objetivo. Es un registro MANUAL: no mueve dinero de
 * ninguna cuenta. El ahorro nunca supera la meta.
 */
export function ContributeSheet({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const contribute = useContributeToGoal();
  const remaining = goal ? Math.max(0, goal.targetAmount - goal.currentAmount) : 0;
  const complete = goal !== null && remaining === 0;

  const close = () => {
    setDigits('');
    setError(null);
    contribute.reset();
    onClose();
  };
  const save = () => {
    if (!goal) return;
    const amount = parseAmountInput(digits);
    if (amount <= 0) {
      setError('Ingresa un monto mayor que 0');
      return;
    }
    setError(null);
    contribute.mutate(
      { goalId: goal.id, amount, previousPercent: goalPercent(goal) },
      { onSuccess: close },
    );
  };

  return (
    <FormSheet
      visible={goal !== null}
      title={goal ? `Abonar a «${goal.name}»` : ''}
      onClose={close}
    >
      {complete ? (
        <Text variant="description" tone="secondary">
          Este objetivo ya está completo.
        </Text>
      ) : (
        <>
          <PillInput
            value={formatAmountInput(digits)}
            onChangeText={(t) => {
              setDigits(sanitizeAmountDigits(t));
              setError(null);
            }}
            placeholder="Monto"
            keyboardType="number-pad"
            autoFocus
            error={error ?? undefined}
            accessibilityLabel="Monto del abono"
          />
          <Text variant="description" tone="secondary" style={styles.hint}>
            {`Te faltan ${formatCurrency(remaining)}. El abono es un registro tuyo: no mueve dinero de tus cuentas.`}
          </Text>
          <PrimaryButton label="Abonar" loading={contribute.isPending} onPress={save} />
          {contribute.error ? <InlineMessage>{contribute.error.message}</InlineMessage> : null}
        </>
      )}
    </FormSheet>
  );
}

const styles = StyleSheet.create({ hint: { marginTop: -4 } });
