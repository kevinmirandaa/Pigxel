import { ManageListScreen } from '@/core/manage/ManageListScreen';
import { useAccounts } from '@/features/accounts';
import { formatCurrency } from '@/lib/formatCurrency';
import { useCurrency } from '@/stores';

export default function SettingsAccountsScreen() {
  const accounts = useAccounts();
  useCurrency();
  return (
    <ManageListScreen
      title="Cuentas"
      description="Dónde guardas tu dinero: efectivo, banco o tarjeta."
      noun="cuenta"
      article="una"
      kind="account"
      addHref="/add/account"
      emptyIcon="piggy-bank"
      isPending={accounts.isPending}
      isError={accounts.isError}
      items={accounts.data?.map((a) => ({
        id: a.id,
        name: a.name,
        emoji: a.icon,
        trailing: formatCurrency(a.balance),
      }))}
    />
  );
}
