// design-spec: app-screens/add-gasto.png · screens/add-gasto.png
import { useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/features/transactions';

/**
 * `?amount=700000` llega desde Consultar ("Crear gasto"): solo precarga el monto, no envía nada.
 * `?subscriptionId=…&title=…&amount=…&icon=…` llega desde "Pagar" de una suscripción: precarga nombre, costo y
 * emoji, obliga a elegir la cuenta y, al guardar, avanza la próxima fecha de cobro.
 */
export default function AddExpenseScreen() {
  const { amount, subscriptionId, title, icon } = useLocalSearchParams<{
    amount?: string;
    subscriptionId?: string;
    title?: string;
    icon?: string;
  }>();
  return (
    <TransactionForm
      type="expense"
      initialAmount={amount?.replace(/\D/g, '')}
      initialTitle={title}
      initialIcon={icon}
      subscriptionId={subscriptionId}
    />
  );
}
