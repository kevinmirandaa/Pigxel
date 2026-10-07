import { ManageListScreen } from '@/core/manage/ManageListScreen';
import { useCategories } from '@/features/categories';

export default function SettingsCategoriesScreen() {
  const categories = useCategories();
  return (
    <ManageListScreen
      title="Categorías"
      description="Organiza tus gastos e ingresos en categorías personales."
      noun="categoría"
      article="una"
      kind="category"
      addHref="/add/category"
      emptyIcon="notebook-text"
      isPending={categories.isPending}
      isError={categories.isError}
      items={categories.data?.map((c) => ({ id: c.id, name: c.name, emoji: c.icon }))}
    />
  );
}
