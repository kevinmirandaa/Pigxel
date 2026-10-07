import { useRouter } from 'expo-router';
import { useCurrency } from '@/stores';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import {
  EmojiField,
  FormField,
  FormScreen,
  MoneyField,
  useFinishForm,
  useInitialEmoji,
  zodFormResolver,
} from '@/core/forms';
import {
  PrimaryButton,
  SelectionSheet,
  SelectorRow,
  Text,
  type SelectionOption,
} from '@/design-system';
import { useAccounts } from '@/features/accounts';
import { useCategories } from '@/features/categories';
import { useMarkSubscriptionPaid } from '@/features/subscriptions/hooks';
import { validateEmoji } from '@/lib/emoji';
import { formatCurrency } from '@/lib/formatCurrency';

import { NO_CATEGORY_VALUE, categoryIdFromChoice, resolveAccountId } from '../form';
import { useCreateTransaction } from '../hooks';
import { createTransactionSchema } from '../schemas';

interface Form {
  icon: string;
  amount: string;
  title: string;
}

/**
 * Formulario de "Agregar ingreso" y "Agregar gasto": monto, descripción (opcional) y selectores de cuenta
 * (y categoría en gastos). La cuenta por defecto es la primera; sin cuentas se pide crear una antes.
 */
export function TransactionForm({
  type,
  initialAmount,
  initialTitle,
  initialIcon: presetIcon,
  subscriptionId,
}: {
  type: 'income' | 'expense';
  /** Monto precargado (viene de Consultar). */
  initialAmount?: string;
  /** Descripción precargada (nombre de la suscripción que se paga). */
  initialTitle?: string;
  /** Emoji precargado (el de la suscripción); sin él se sortea uno. */
  initialIcon?: string;
  /** Suscripción que se está pagando: obliga a elegir cuenta y, al guardar, avanza su próxima fecha de cobro. */
  subscriptionId?: string;
}) {
  useCurrency();
  const router = useRouter();
  const finish = useFinishForm();
  const randomIcon = useInitialEmoji(type);
  const initialIcon = presetIcon && validateEmoji(presetIcon) ? presetIcon : randomIcon;
  const markPaid = useMarkSubscriptionPaid();
  const [payError, setPayError] = useState<string | null>(null);
  const create = useCreateTransaction();
  const accounts = useAccounts();
  const categories = useCategories();
  const [accountChoice, setAccountChoice] = useState<string | null>(null);
  const [categoryChoice, setCategoryChoice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'account' | 'category' | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);

  const isExpense = type === 'expense';
  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  // Pagar una suscripción obliga a elegir la cuenta (no se asume la primera).
  const accountId = subscriptionId
    ? accountList.some((a) => a.id === accountChoice)
      ? accountChoice
      : null
    : resolveAccountId(accountList, accountChoice);
  const account = accountList.find((a) => a.id === accountId);
  const category = (categories.data ?? []).find((c) => c.id === categoryChoice);
  const noAccounts = accounts.isSuccess && accountList.length === 0;

  const { control, handleSubmit, setFocus } = useForm<Form>({
    resolver: zodFormResolver<Form>(
      createTransactionSchema.pick({ icon: true, amount: true, title: true }),
    ),
    defaultValues: { icon: initialIcon, amount: initialAmount ?? '', title: initialTitle ?? '' },
  });

  const submit = handleSubmit((v) => {
    if (!accountId) {
      setAccountError('Elige una cuenta');
      return;
    }
    const input = createTransactionSchema.parse({
      type,
      amount: v.amount,
      title: v.title,
      icon: v.icon,
      accountId,
      categoryId: isExpense ? categoryIdFromChoice(categoryChoice) : null,
    });
    setPayError(null);
    create.mutate(input, {
      onSuccess: async () => {
        if (subscriptionId) {
          try {
            await markPaid.mutateAsync(subscriptionId);
          } catch {
            setPayError(
              'El gasto se registró, pero no pudimos actualizar la próxima fecha de cobro de la suscripción.',
            );
            return;
          }
        }
        finish();
      },
    });
  });

  const accountOptions: SelectionOption<string>[] = accountList.map((a) => ({
    value: a.id,
    label: a.name,
    emoji: a.icon,
    detail: formatCurrency(a.balance),
  }));
  const categoryOptions: SelectionOption<string>[] = [
    { value: NO_CATEGORY_VALUE, label: 'Sin categoría' },
    ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.icon })),
  ];

  return (
    <>
      <FormScreen
        title={
          subscriptionId ? 'Pagar suscripción' : isExpense ? 'Agregar gasto' : 'Agregar ingreso'
        }
        submitLabel={subscriptionId ? 'Pagar' : 'Agregar'}
        onSubmit={submit}
        loading={create.isPending}
        disabled={noAccounts}
        error={create.error?.message ?? payError ?? undefined}
      >
        <EmojiField control={control} name="icon" />
        <MoneyField
          control={control}
          name="amount"
          placeholder="Monto"
          returnKeyType="next"
          onSubmitEditing={() => setFocus('title')}
        />
        <FormField
          control={control}
          name="title"
          placeholder="Descripción"
          maxLength={60}
          autoCapitalize="sentences"
          returnKeyType="done"
        />
        {noAccounts ? (
          <View style={styles.noAccounts}>
            <Text variant="description" tone="secondary" style={{ textAlign: 'center' }}>
              Primero crea una cuenta
            </Text>
            <PrimaryButton
              variant="glass"
              label="Crear cuenta"
              withArrow={false}
              onPress={() => router.push('/add/account')}
            />
          </View>
        ) : (
          <SelectorRow
            label="Cuenta"
            value={account?.name}
            emoji={account?.icon}
            error={accountError ?? undefined}
            onPress={() => setSheet('account')}
          />
        )}
        {isExpense ? (
          <SelectorRow
            label="Categoría"
            value={
              category?.name ?? (categoryChoice === NO_CATEGORY_VALUE ? 'Sin categoría' : undefined)
            }
            emoji={category?.icon}
            onPress={() => setSheet('category')}
          />
        ) : null}
        {accounts.isError ? (
          <Text variant="fieldLabel" tone="secondary">
            No pudimos cargar tus cuentas.
          </Text>
        ) : null}
      </FormScreen>
      <SelectionSheet
        visible={sheet === 'account'}
        title="Cuenta"
        options={accountOptions}
        selected={accountId}
        onSelect={(value) => {
          setAccountChoice(value);
          setAccountError(null);
        }}
        onClose={() => setSheet(null)}
      />
      <SelectionSheet
        visible={sheet === 'category'}
        title="Categoría"
        options={categoryOptions}
        selected={categoryChoice}
        onSelect={setCategoryChoice}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({ noAccounts: { gap: 12 } });
