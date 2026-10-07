import { useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { getRepositories } from '@/data';

import { CATEGORIES_KEY } from '../categories/queryKeys';
import { invalidateFinancialQueries } from '../invalidate';
import { deleteConfirmation, type DeleteKind } from './messages';

/**
 * Eliminar un elemento de una lista: `confirm` carga el efecto real (movimientos afectados) y pregunta con una
 * alerta nativa; `remove` borra con el repositorio y actualiza saldos, pestañas y listas.
 */
export function useDeleteItem(kind: DeleteKind) {
  const queryClient = useQueryClient();

  const countImpact = async (id: string): Promise<number> => {
    const repos = getRepositories();
    if (kind === 'account') return repos.accounts.countTransactions(id);
    if (kind === 'category') return repos.categories.countTransactions(id);
    return 0;
  };

  const confirm = async (id: string, name: string): Promise<boolean> => {
    let impact = 0;
    try {
      impact = await countImpact(id);
    } catch {
      // Sin saber el efecto real no se arriesgan datos.
      Alert.alert('No pudimos comprobar los movimientos', 'Inténtalo de nuevo en un momento.');
      return false;
    }
    const { title, message } = deleteConfirmation(kind, name, impact);
    return new Promise<boolean>((resolve) => {
      Alert.alert(
        title,
        message,
        [
          { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Eliminar', style: 'destructive', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });
  };

  const remove = async (id: string): Promise<void> => {
    const repos = getRepositories();
    if (kind === 'account') await repos.accounts.delete(id);
    else if (kind === 'category') await repos.categories.delete(id);
    else if (kind === 'subscription') await repos.subscriptions.delete(id);
    else if (kind === 'transaction') await repos.transactions.delete(id);
    else await repos.goals.delete(id);
    await Promise.all([
      invalidateFinancialQueries(queryClient),
      queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY }),
    ]);
  };

  return { confirm, remove };
}
