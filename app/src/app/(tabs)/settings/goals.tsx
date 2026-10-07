import { useState } from 'react';

import { ManageListScreen } from '@/core/manage/ManageListScreen';
import type { Goal } from '@/data';
import { ContributeSheet, useGoals } from '@/features/goals';
import { formatCurrency } from '@/lib/formatCurrency';
import { useCurrency } from '@/stores';

export default function SettingsGoalsScreen() {
  const goals = useGoals();
  const [contributing, setContributing] = useState<Goal | null>(null);
  useCurrency();
  return (
    <>
      <ManageListScreen
        title="Objetivos"
        description="Define tus metas y sigue el progreso de tus ahorros. Toca un objetivo para abonar."
        noun="objetivo"
        article="uno"
        kind="goal"
        addHref="/add/goal"
        emptyIcon="target"
        isPending={goals.isPending}
        isError={goals.isError}
        onItemPress={(id) => setContributing(goals.data?.find((g) => g.id === id) ?? null)}
        items={goals.data?.map((g) => ({
          id: g.id,
          name: g.name,
          emoji: g.icon,
          subtitle: `Meta ${formatCurrency(g.targetAmount)} · ${g.progressPercent} %`,
          trailing: formatCurrency(g.currentAmount),
        }))}
      />
      <ContributeSheet goal={contributing} onClose={() => setContributing(null)} />
    </>
  );
}
