/** Filas del Excel de movimientos (puro, sin React Native). Nunca incluye ids internos ni tokens. */
import type { Account, Category, Transaction } from '../../data/models';
import { inRange, localDateTime, periodLabel, type ExportPeriod, periodRange } from './period';

export const MOVEMENT_HEADERS = [
  'Fecha',
  'Tipo',
  'Descripción',
  'Categoría',
  'Cuenta',
  'Monto',
  'Moneda',
] as const;

export type MovementRow = [string, string, string, string, string, number, string];

/** Ingresos suman (+), gastos restan (−). */
export const signedAmount = (t: Pick<Transaction, 'type' | 'amount'>): number =>
  t.type === 'income' ? t.amount : -t.amount;

/** Filas más recientes primero. `currency` es el código de la moneda de la app (CRC/USD). */
export function buildMovementsRows(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
  currency: string,
): MovementRow[] {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  return [...transactions]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .map((t): MovementRow => [
      localDateTime(new Date(t.occurredAt)),
      t.type === 'income' ? 'Ingreso' : 'Gasto',
      t.title,
      (t.categoryId && categoryName.get(t.categoryId)) || 'Sin categoría',
      accountName.get(t.accountId) ?? '',
      signedAmount(t),
      currency,
    ]);
}

export interface ExportSummary {
  label: string;
  income: number;
  expense: number;
  balance: number;
  count: number;
}

export function buildSummary(
  transactions: readonly Transaction[],
  period: ExportPeriod,
  now: Date = new Date(),
): ExportSummary {
  const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  return {
    label: periodLabel(period, now),
    income,
    expense,
    balance: income - expense,
    count: transactions.length,
  };
}

/** Movimientos que caen dentro del periodo. */
export function filterByPeriod(
  transactions: readonly Transaction[],
  period: ExportPeriod,
  now: Date = new Date(),
): Transaction[] {
  const range = periodRange(period, now);
  return transactions.filter((t) => inRange(t.occurredAt, range));
}
