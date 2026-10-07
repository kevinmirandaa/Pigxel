import type { Repositories } from '../../data/repositories';
import type { SpendingLimit } from '../../data/models';

export interface ConsultContext {
  balance: number;
  limit: SpendingLimit;
}

/**
 * Datos que necesita la pantalla Consultar: saldo total y límite por compra de Ajustes. Con esto + lo que
 * escribe el usuario se llama `computeConsult`.
 */
export async function getConsultContext(
  repos: Pick<Repositories, 'accounts' | 'settings'>,
): Promise<ConsultContext> {
  const [balance, settings] = await Promise.all([
    repos.accounts.getTotalBalance(),
    repos.settings.getSettings(),
  ]);
  return { balance, limit: settings.spendingLimit };
}
