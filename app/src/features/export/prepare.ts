/** Prepara el Excel de movimientos con los repositorios del usuario (RLS). Sin React Native. */
import type { Repositories } from '../../data/repositories';
import { exportFileName, type ExportPeriod } from './period';
import { buildMovementsRows, buildSummary, filterByPeriod } from './rows';
import { buildXlsx } from './xlsx';

export type PreparedExport =
  { status: 'empty' } | { status: 'ready'; bytes: Uint8Array; fileName: string; count: number };

export async function prepareMovementsExport(
  repos: Pick<Repositories, 'transactions' | 'accounts' | 'categories' | 'settings'>,
  period: ExportPeriod,
  now: Date = new Date(),
): Promise<PreparedExport> {
  const [all, accounts, categories, settings] = await Promise.all([
    repos.transactions.list(),
    repos.accounts.list(),
    repos.categories.list(),
    repos.settings.getSettings(),
  ]);
  const transactions = filterByPeriod(all, period, now);
  if (transactions.length === 0) return { status: 'empty' };
  const rows = buildMovementsRows(transactions, accounts, categories, settings.currency);
  const summary = buildSummary(transactions, period, now);
  return {
    status: 'ready',
    bytes: buildXlsx(rows, summary),
    fileName: exportFileName(now),
    count: transactions.length,
  };
}
