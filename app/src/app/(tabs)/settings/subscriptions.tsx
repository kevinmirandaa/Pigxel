import { ManageListScreen } from '@/core/manage/ManageListScreen';
import { PLAN_LABEL, useSubscriptions } from '@/features/subscriptions';
import { formatShortDate } from '@/lib/dates';
import { formatCurrency } from '@/lib/formatCurrency';
import { parseLocalDate } from '@/lib/planPeriod';
import { useCurrency } from '@/stores';

export default function SettingsSubscriptionsScreen() {
  const subscriptions = useSubscriptions();
  useCurrency();
  return (
    <ManageListScreen
      title="Suscripciones"
      description="Lleva el registro de tus pagos periódicos y sus próximas fechas."
      noun="suscripción"
      article="una"
      kind="subscription"
      addHref="/add/subscription"
      emptyIcon="credit-card"
      isPending={subscriptions.isPending}
      isError={subscriptions.isError}
      items={subscriptions.data?.map((s) => ({
        id: s.id,
        name: s.name,
        emoji: s.icon,
        subtitle: `${PLAN_LABEL[s.plan]} · ${formatShortDate(parseLocalDate(s.nextChargeAt))}`,
        trailing: formatCurrency(s.cost),
      }))}
    />
  );
}
