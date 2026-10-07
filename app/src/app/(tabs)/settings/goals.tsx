import { ManageListScreen } from '@/core/manage/ManageListScreen';
import { useGoals } from '@/features/goals';
import { formatCurrency } from '@/lib/formatCurrency';
import { useCurrency } from '@/stores';

export default function SettingsGoalsScreen() {
  const goals = useGoals();
  useCurrency();
  return (
    <ManageListScreen
      title="Objetivos"
      description="Define tus metas y sigue el progreso de tus ahorros."
      noun="objetivo"
      article="uno"
      kind="goal"
      addHref="/add/goal"
      emptyIcon="target"
      isPending={goals.isPending}
      isError={goals.isError}
      items={goals.data?.map((g) => ({
        id: g.id,
        name: g.name,
        emoji: g.icon,
        subtitle: `Meta ${formatCurrency(g.targetAmount)} · ${g.progressPercent} %`,
        trailing: formatCurrency(g.currentAmount),
      }))}
    />
  );
}
