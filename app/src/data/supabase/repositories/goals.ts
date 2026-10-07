import { validateEmoji } from '../../../lib/emoji';
import { applyContribution } from '../../../features/goals/contribute';
import type { GoalRepository } from '../../repositories';
import { FriendlyError, toFriendlyError } from '../errors';
import { goalFromRow } from '../mappers';
import type { PigxelClient } from '../types';
import { deleteById } from './deleteById';

export function createGoalRepository(client: PigxelClient): GoalRepository {
  return {
    delete: (id) => deleteById(client, 'goals', id),

    async list() {
      const { data, error } = await client
        .from('goals')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw toFriendlyError(error);
      return (data ?? []).map(goalFromRow);
    },

    async create({ name, icon, targetAmount, initialAmount }) {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError('Ingresa un nombre');
      if (!validateEmoji(icon)) throw new FriendlyError('Elige un solo emoji');
      if (!Number.isInteger(targetAmount) || targetAmount <= 0) {
        throw new FriendlyError('El monto objetivo debe ser un entero mayor que 0');
      }
      if (!Number.isInteger(initialAmount) || initialAmount < 0) {
        throw new FriendlyError('El monto inicial debe ser un entero de 0 o más');
      }
      if (initialAmount > targetAmount) {
        throw new FriendlyError('El monto inicial no puede superar el objetivo');
      }

      const { data, error } = await client
        .from('goals')
        .insert({
          name: cleanName,
          icon,
          target_amount: targetAmount,
          current_amount: initialAmount,
        })
        .select('*')
        .single();
      if (error) throw toFriendlyError(error);
      return goalFromRow(data);
    },

    async contribute(id, amount) {
      if (!Number.isInteger(amount) || amount <= 0) {
        throw new FriendlyError('El abono debe ser un entero mayor que 0');
      }
      const { data: row, error: readError } = await client
        .from('goals')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (readError) throw toFriendlyError(readError);
      if (!row) throw new FriendlyError('No encontramos ese objetivo');
      const { data, error } = await client
        .from('goals')
        .update({
          current_amount: applyContribution(row.current_amount, row.target_amount, amount),
        })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw toFriendlyError(error);
      return goalFromRow(data);
    },
  };
}
