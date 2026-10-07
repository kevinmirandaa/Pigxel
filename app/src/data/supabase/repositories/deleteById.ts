import { FriendlyError, toFriendlyError } from '../errors';
import type { PigxelClient } from '../types';

type Table = 'accounts' | 'categories' | 'subscriptions' | 'goals' | 'transactions';

/**
 * Borra una fila por id con la sesión del usuario (RLS: solo puede borrar lo suyo). Si no se borró nada
 * (no existe o es de otro usuario) lanza un mensaje claro en lugar de fingir que funcionó.
 */
export async function deleteById(client: PigxelClient, table: Table, id: string): Promise<void> {
  const { data, error } = await client.from(table).delete().eq('id', id).select('id');
  if (error) throw toFriendlyError(error);
  if (!data || data.length === 0) throw new FriendlyError('No encontramos ese elemento');
}

/** Cuántos movimientos dependen de una cuenta o categoría (para avisar antes de borrarla). */
export async function countTransactionsBy(
  client: PigxelClient,
  column: 'account_id' | 'category_id',
  id: string,
): Promise<number> {
  const { count, error } = await client
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq(column, id);
  if (error) throw toFriendlyError(error);
  return count ?? 0;
}
