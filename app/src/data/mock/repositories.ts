import type {
  AccountRepository,
  AuthRepository,
  CategoryRepository,
  GoalRepository,
  Repositories,
  SettingsRepository,
  SubscriptionRepository,
  TransactionRepository,
} from '../repositories';
import type { AuthSession, TransactionType } from '../models';
import { env } from '@/core/config/env';
import { applyContribution } from '@/features/goals/contribute';
import {
  addPlanPeriod,
  monthlyEquivalent,
  nextChargeAfterPayment,
  parseLocalDate,
  toLocalDateString,
} from '@/lib/planPeriod';
import { percent } from '@/lib/utils';
import * as seed from './data';

/** Código de verificación válido en modo mock (desarrollo): 123456. */
export const MOCK_OTP_CODE = '123456';

const delay = <T>(value: T, ms = 120): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

let counter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${++counter}`;

export function createMockRepositories(): Repositories {
  // Estado en memoria: se reinicia al recargar la app.
  const accounts = [...seed.accounts];
  const categories = [...seed.categories];
  const transactions = [...seed.transactions];
  const subscriptions = [...seed.subscriptions];
  const goals = [...seed.goals];
  let balanceOffset = 0; // saldo de cuentas borradas (el total del mock es una constante de ejemplo)
  let profile = { ...seed.profile };
  let settings = { ...seed.settings };

  let session: AuthSession | null = env.mockSignedIn
    ? { userId: profile.id, email: profile.email }
    : null;
  const listeners = new Set<(s: AuthSession | null) => void>();
  const setSession = (s: AuthSession | null) => {
    session = s;
    listeners.forEach((l) => l(s));
  };

  const auth: AuthRepository = {
    getSession: () => delay(session),
    async signUp() {
      // Con confirmación de correo: el código de desarrollo es 123456 (MOCK_OTP_CODE).
      return delay({ needsCode: true as const });
    },
    async signIn({ email }) {
      const s = { userId: profile.id, email };
      setSession(s);
      return delay(s);
    },
    async requestLoginCode() {
      return delay('login' as const);
    },
    async verifyCode({ email, code }) {
      if (code !== MOCK_OTP_CODE)
        throw new Error('Código incorrecto. Revísalo e inténtalo de nuevo.');
      const s = { userId: profile.id, email };
      setSession(s);
      return delay(s);
    },
    async resendCode() {
      return delay(undefined);
    },
    async signOut() {
      setSession(null);
    },
    requestPasswordReset: () => delay(undefined),
    async verifyResetCode({ code }) {
      if (code !== MOCK_OTP_CODE)
        throw new Error('Código incorrecto. Revísalo e inténtalo de nuevo.');
    },
    updatePassword: () => delay(undefined),
    changePassword: () => delay(undefined),
    onAuthStateChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  const accountsRepo: AccountRepository = {
    list: () => delay([...accounts]),
    async create({ name, icon, initialAmount, description }) {
      const account = {
        id: newId('acc'),
        name,
        description: description?.trim() || null,
        icon,
        initialAmount,
        balance: initialAmount,
      };
      accounts.push(account);
      return delay(account);
    },
    getTotalBalance: () => delay(seed.MOCK_TOTAL_BALANCE + balanceOffset),
    async delete(id) {
      const i = accounts.findIndex((a) => a.id === id);
      if (i < 0) throw new Error('No encontramos ese elemento');
      balanceOffset -= accounts[i]!.balance;
      accounts.splice(i, 1);
      // Igual que la base de datos: los movimientos de la cuenta se eliminan con ella.
      for (let k = transactions.length - 1; k >= 0; k -= 1) {
        if (transactions[k]!.accountId === id) transactions.splice(k, 1);
      }
      return delay(undefined);
    },
    countTransactions: (id) => delay(transactions.filter((t) => t.accountId === id).length),
  };

  const categoriesRepo: CategoryRepository = {
    list: () => delay([...categories]),
    async create({ name, icon }) {
      const category = { id: newId('cat'), name, icon };
      categories.push(category);
      return delay(category);
    },
    async delete(id) {
      const i = categories.findIndex((c) => c.id === id);
      if (i < 0) throw new Error('No encontramos ese elemento');
      const [removed] = categories.splice(i, 1);
      // Igual que la base de datos: los movimientos se conservan sin categoría.
      for (const t of transactions) {
        if (t.categoryId === id) {
          t.categoryId = null;
          t.categoryLabel = t.type === 'income' ? 'Ingreso' : 'Sin categoría';
          // Solo si el emoji era el de la categoría: un emoji propio del movimiento se conserva.
          if (t.icon === removed!.icon) t.icon = t.type === 'income' ? '💰' : '💸';
        }
      }
      return delay(undefined);
    },
    countTransactions: (id) => delay(transactions.filter((t) => t.categoryId === id).length),
  };

  const transactionsRepo: TransactionRepository = {
    async list({ type = 'all', search, limit } = {}) {
      let result = transactions
        .filter((t) => type === 'all' || t.type === type)
        .filter((t) => !search || t.title.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
      if (limit) result = result.slice(0, limit);
      return delay(result);
    },
    async create(input) {
      const account = accounts.find((a) => a.id === input.accountId);
      const category = categories.find((c) => c.id === input.categoryId);
      const tx = {
        ...input,
        id: newId('tx'),
        categoryLabel: category?.name ?? (input.type === 'income' ? 'Ingreso' : 'Sin categoría'),
        icon: input.icon ?? category?.icon ?? (input.type === 'income' ? '💰' : '💸'),
        occurredAt: new Date().toISOString(),
      };
      transactions.unshift(tx);
      if (account) account.balance += input.type === 'income' ? input.amount : -input.amount;
      return delay(tx);
    },
    async delete(id) {
      const index = transactions.findIndex((t) => t.id === id);
      if (index < 0) throw new Error('No encontramos ese elemento');
      const [tx] = transactions.splice(index, 1);
      const account = accounts.find((a) => a.id === tx!.accountId);
      if (account) account.balance += tx!.type === 'income' ? -tx!.amount : tx!.amount;
      return delay(undefined);
    },
    getPeriodTotal: (type: TransactionType) =>
      delay(type === 'expense' ? seed.MOCK_PERIOD_EXPENSES : seed.MOCK_PERIOD_INCOME),
    getWeeklySeries: () => delay([...seed.weeklyExpenseSeries]),
  };

  const subscriptionsRepo: SubscriptionRepository = {
    list: () => delay([...subscriptions]),
    async create({ name, icon, cost, status, plan, firstChargeAt }) {
      const sub = {
        id: newId('sub'),
        name,
        icon,
        cost,
        status,
        plan,
        nextChargeAt: (firstChargeAt
          ? parseLocalDate(firstChargeAt)
          : addPlanPeriod(new Date(), plan)
        ).toISOString(),
      };
      subscriptions.push(sub);
      return delay(sub);
    },
    async markPaid(id) {
      const sub = subscriptions.find((s) => s.id === id);
      if (!sub) throw new Error('No encontramos esa suscripción');
      const current = parseLocalDate(toLocalDateString(new Date(sub.nextChargeAt)));
      sub.nextChargeAt = nextChargeAfterPayment(current, sub.plan, new Date()).toISOString();
      return delay({ ...sub });
    },
    async delete(id) {
      const i = subscriptions.findIndex((s) => s.id === id);
      if (i < 0) throw new Error('No encontramos ese elemento');
      subscriptions.splice(i, 1);
      return delay(undefined);
    },
    async getMonthlyCost() {
      const total = subscriptions
        .filter((sub) => sub.status === 'active')
        .reduce((sum, sub) => sum + monthlyEquivalent(sub.cost, sub.plan), 0);
      return delay(Math.round(total));
    },
  };

  const goalsRepo: GoalRepository = {
    list: () => delay([...goals]),
    async create({ name, icon, targetAmount, initialAmount }) {
      const goal = {
        id: newId('goal'),
        name,
        icon,
        targetAmount,
        currentAmount: initialAmount,
        progressPercent: percent(initialAmount, targetAmount),
      };
      goals.push(goal);
      return delay(goal);
    },
    async contribute(id, amount) {
      const goal = goals.find((g) => g.id === id);
      if (!goal) throw new Error('No encontramos ese objetivo');
      goal.currentAmount = applyContribution(goal.currentAmount, goal.targetAmount, amount);
      goal.progressPercent = percent(goal.currentAmount, goal.targetAmount);
      return delay({ ...goal });
    },
    async delete(id) {
      const i = goals.findIndex((g) => g.id === id);
      if (i < 0) throw new Error('No encontramos ese elemento');
      goals.splice(i, 1);
      return delay(undefined);
    },
  };

  const settingsRepo: SettingsRepository = {
    getProfile: () => delay(profile),
    async updateProfile(patch) {
      profile = { ...profile, ...patch };
      return delay(profile);
    },
    getSettings: () => delay(settings),
    async updateSettings(patch) {
      settings = { ...settings, ...patch };
      return delay(settings);
    },
    async deleteAccount() {
      await auth.signOut();
    },
  };

  return {
    auth,
    accounts: accountsRepo,
    categories: categoriesRepo,
    transactions: transactionsRepo,
    subscriptions: subscriptionsRepo,
    goals: goalsRepo,
    settings: settingsRepo,
  };
}
