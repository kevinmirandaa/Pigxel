import { validateEmoji } from '../../../lib/emoji';
import type { Transaction, TransactionType } from '../../models';
import type { TransactionRepository } from '../../repositories';
import { FriendlyError, toFriendlyError } from '../errors';
import { transactionFromRow, type TransactionWithCategory } from '../mappers';
import { deleteById } from './deleteById';
import type { PigxelClient } from '../types';
import { buildWeeklySeries, sumAmounts, weekRange } from '../week';

/** Movimiento + su categoría (clave foránea compuesta: se nombra para evitar ambigüedad). */
const SELECT_WITH_CATEGORY =
  '*, category:categories!transactions_category_id_user_id_fkey(name, icon)';

/** PostgREST responde PGRST204 (o 42703) cuando una columna del insert no existe en la tabla. */
export function isMissingIconColumn(error: { code?: string; message?: string }): boolean {
  return (error.code === 'PGRST204' || error.code === '42703') && /icon/i.test(error.message ?? '');
}

const WRITE_ERRORS = {
  '23503': 'La cuenta o la categoría no es válida',
  '23514': 'El monto debe ser mayor que 0',
};

/** Sin mayúsculas ni acentos: "cafe" encuentra "Café". */
const fold = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Tope de filas al buscar (la búsqueda por texto se filtra en el cliente, ver `list`). */
const SEARCH_FETCH_LIMIT = 1000;

export function createTransactionRepository(client: PigxelClient): TransactionRepository {
  async function weekRows(type: TransactionType) {
    const { start, end } = weekRange();
    const { data, error } = await client
      .from('transactions')
      .select('amount, occurred_at')
      .eq('type', type)
      .gte('occurred_at', start.toISOString())
      .lt('occurred_at', end.toISOString());
    if (error) throw toFriendlyError(error);
    return data ?? [];
  }

  return {
    async list({ type = 'all', search, limit } = {}) {
      const term = search?.trim() ?? '';
      let query = client
        .from('transactions')
        .select(SELECT_WITH_CATEGORY)
        .order('occurred_at', { ascending: false });
      if (type !== 'all') query = query.eq('type', type);
      // Con texto de búsqueda se filtra por título o categoría (insensible a mayúsculas y acentos)
      // en el cliente: PostgREST no combina OR entre columnas propias y de una tabla embebida.
      query = query.limit(term ? SEARCH_FETCH_LIMIT : (limit ?? SEARCH_FETCH_LIMIT));

      const { data, error } = await query;
      if (error) throw toFriendlyError(error);

      let result: Transaction[] = ((data ?? []) as unknown as TransactionWithCategory[]).map(
        transactionFromRow,
      );
      if (term) {
        const needle = fold(term);
        result = result.filter((t) => fold(`${t.title} ${t.categoryLabel}`).includes(needle));
      }
      return limit ? result.slice(0, limit) : result;
    },

    async create({ type, amount, title, accountId, categoryId, icon }) {
      if (!Number.isInteger(amount) || amount <= 0) {
        throw new FriendlyError('El monto debe ser un entero mayor que 0');
      }
      if (icon !== undefined && !validateEmoji(icon))
        throw new FriendlyError('Elige un solo emoji');
      const base = {
        type,
        amount,
        title: title.trim(),
        account_id: accountId,
        category_id: categoryId,
      };
      const insert = (row: typeof base & { icon?: string }) =>
        client.from('transactions').insert(row).select(SELECT_WITH_CATEGORY).single();

      let result = await insert(icon ? { ...base, icon } : base);
      // La columna `icon` es una migración opcional: si aún no existe, se guarda sin el emoji propio.
      if (icon && result.error && isMissingIconColumn(result.error)) result = await insert(base);
      if (result.error) throw toFriendlyError(result.error, WRITE_ERRORS);
      return transactionFromRow(result.data as unknown as TransactionWithCategory);
    },

    delete: (id) => deleteById(client, 'transactions', id),

    async getPeriodTotal(type) {
      return sumAmounts(await weekRows(type));
    },

    async getWeeklySeries(type) {
      return buildWeeklySeries(await weekRows(type));
    },
  };
}
