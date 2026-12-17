/**
 * Repositorios LOCALES (SQLite): mismo contrato que el mock. Toda escritura es atómica y los borrados son reales
 * (la base hace la cascada con sus claves foráneas). Sin React Native.
 */
import { applyContribution } from '../../features/goals/contribute';
import { validateEmoji } from '../../lib/emoji';
import {
  addPlanPeriod,
  monthlyEquivalent,
  nextChargeAfterPayment,
  parseLocalDate,
  toLocalDateString,
} from '../../lib/planPeriod';
import { percent } from '../../lib/utils';
import type {
  Account,
  Category,
  Goal,
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
  Transaction,
  TransactionType,
  UserProfile,
  UserSettings,
} from '../models';
import type {
  AccountRepository,
  CategoryRepository,
  GoalRepository,
  SettingsRepository,
  SubscriptionRepository,
  TransactionRepository,
} from '../repositories';
import { FriendlyError } from '../shared/errors';
import { buildWeeklySeries, sumAmounts, weekRange } from '../shared/week';
import type { SqlDriver, SqlValue } from './driver';
import { newId, nowIso } from './ids';

export interface LocalDeps {
  db: SqlDriver;
  userId: string;
  /** Cambia el correo con el que se inicia sesión. */
  changeEmail?: (userId: string, email: string) => void;
  /** Borra la base del usuario y su cuenta. */
  deleteUser?: () => void;
}

const fold = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const collate = (a: string, b: string): number => a.localeCompare(b, 'es', { sensitivity: 'base' });
const PLANS: SubscriptionPlan[] = ['weekly', 'monthly', 'yearly'];
const STATUSES: SubscriptionStatus[] = ['active', 'inactive'];

const DEFAULT_EXPENSE_EMOJI = '💸';
const DEFAULT_INCOME_EMOJI = '💰';

interface AccountRow {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  initial_amount: number;
  balance?: number;
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    initialAmount: row.initial_amount,
    balance: row.balance ?? row.initial_amount,
  };
}

const ACCOUNT_SELECT = `
  select a.id, a.name, a.description, a.icon, a.initial_amount,
         a.initial_amount + coalesce((
           select sum(case t.type when 'income' then t.amount else -t.amount end)
           from transactions t where t.account_id = a.id
         ), 0) as balance
  from accounts a`;

function createLocalAccountRepository(deps: LocalDeps): AccountRepository {
  const { db } = deps;
  const byId = (id: string): Account => {
    const row = db.get<AccountRow>(`${ACCOUNT_SELECT} where a.id = ?`, [id]);
    if (!row) throw new FriendlyError('No encontramos ese elemento');
    return toAccount(row);
  };
  return {
    async list() {
      return db
        .all<AccountRow>(`${ACCOUNT_SELECT} order by a.created_at asc, a.id asc`)
        .map(toAccount);
    },

    async create({ name, icon, initialAmount, description }) {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError('Ingresa un nombre');
      if (cleanName.length > 60) throw new FriendlyError('El nombre es demasiado largo');
      if (!validateEmoji(icon)) throw new FriendlyError('Elige un solo emoji');
      if (!Number.isInteger(initialAmount) || initialAmount < 0) {
        throw new FriendlyError('El monto inicial debe ser un entero de 0 o más');
      }
      const cleanDescription = description?.trim() || null;
      if (cleanDescription && cleanDescription.length > 120) {
        throw new FriendlyError('La descripción es demasiado larga (máximo 120 caracteres)');
      }
      const id = newId();
      db.run(
        `insert into accounts (id, name, description, icon, initial_amount, created_at)
         values (?, ?, ?, ?, ?, ?)`,
        [id, cleanName, cleanDescription, icon, initialAmount, nowIso()],
      );
      return byId(id);
    },

    async getTotalBalance() {
      return db.all<AccountRow>(ACCOUNT_SELECT).reduce((s, r) => s + (r.balance ?? 0), 0);
    },

    async delete(id) {
      const { changes } = db.run('delete from accounts where id = ?', [id]);
      if (!changes) throw new FriendlyError('No encontramos ese elemento');
    },

    async countTransactions(id) {
      return (
        db.get<{ n: number }>('select count(*) as n from transactions where account_id = ?', [id])
          ?.n ?? 0
      );
    },
  };
}

function createLocalCategoryRepository(deps: LocalDeps): CategoryRepository {
  const { db } = deps;
  return {
    async list() {
      return db
        .all<Category>('select id, name, icon from categories')
        .sort((a, b) => collate(a.name, b.name));
    },

    async create({ name, icon }) {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError('Ingresa un nombre');
      if (cleanName.length > 40) throw new FriendlyError('El nombre es demasiado largo');
      if (!validateEmoji(icon)) throw new FriendlyError('Elige un solo emoji');
      const dup = db.get<{ id: string }>('select id from categories where lower(name) = lower(?)', [
        cleanName,
      ]);
      if (dup) throw new FriendlyError('Ya tienes una categoría con ese nombre');
      const id = newId();
      db.run('insert into categories (id, name, icon, created_at) values (?, ?, ?, ?)', [
        id,
        cleanName,
        icon,
        nowIso(),
      ]);
      return { id, name: cleanName, icon };
    },

    async delete(id) {
      const { changes } = db.run('delete from categories where id = ?', [id]);
      if (!changes) throw new FriendlyError('No encontramos ese elemento');
    },

    async countTransactions(id) {
      return (
        db.get<{ n: number }>('select count(*) as n from transactions where category_id = ?', [id])
          ?.n ?? 0
      );
    },
  };
}

interface TxRow {
  id: string;
  type: string;
  title: string;
  amount: number;
  account_id: string;
  category_id: string | null;
  icon: string | null;
  occurred_at: string;
  cat_name: string | null;
  cat_icon: string | null;
}

const TX_SELECT = `
  select t.id, t.type, t.title, t.amount, t.account_id, t.category_id, t.icon, t.occurred_at,
         c.name as cat_name, c.icon as cat_icon
  from transactions t
  left join categories c on c.id = t.category_id
  where 1 = 1`;

function toTransaction(row: TxRow): Transaction {
  const type = row.type as TransactionType;
  return {
    id: row.id,
    type,
    title: row.title.trim() || row.cat_name || (type === 'income' ? 'Ingreso' : 'Gasto'),
    amount: row.amount,
    accountId: row.account_id,
    categoryId: row.category_id,
    categoryLabel: row.cat_name ?? (type === 'income' ? 'Ingreso' : 'Sin categoría'),
    icon:
      row.icon ??
      row.cat_icon ??
      (type === 'income' ? DEFAULT_INCOME_EMOJI : DEFAULT_EXPENSE_EMOJI),
    occurredAt: row.occurred_at,
  };
}

function createLocalTransactionRepository(deps: LocalDeps): TransactionRepository {
  const { db } = deps;

  function weekRows(type: TransactionType) {
    const { start, end } = weekRange();
    return db.all<{ amount: number; occurred_at: string }>(
      `select amount, occurred_at from transactions
       where type = ? and occurred_at >= ? and occurred_at < ?`,
      [type, start.toISOString(), end.toISOString()],
    );
  }

  return {
    async list({ type = 'all', search, limit } = {}) {
      const term = search?.trim() ?? '';
      const params: SqlValue[] = [];
      let sql = TX_SELECT;
      if (type !== 'all') {
        sql += ' and t.type = ?';
        params.push(type);
      }
      sql += ' order by t.occurred_at desc, t.id asc';
      let result = db.all<TxRow>(sql, params).map(toTransaction);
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
      const cleanTitle = title.trim();
      if (cleanTitle.length > 120) throw new FriendlyError('La descripción es demasiado larga');
      const account = db.get<{ id: string }>('select id from accounts where id = ?', [accountId]);
      const category =
        categoryId === null
          ? true
          : db.get<{ id: string }>('select id from categories where id = ?', [categoryId]);
      if (!account || !category) throw new FriendlyError('La cuenta o la categoría no es válida');
      const id = newId();
      const ts = nowIso();
      db.run(
        `insert into transactions (id, account_id, category_id, type, title, amount, icon, occurred_at, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, accountId, categoryId, type, cleanTitle, amount, icon ?? null, ts, ts],
      );
      return toTransaction(db.get<TxRow>(`${TX_SELECT} and t.id = ?`, [id]) as TxRow);
    },

    async delete(id) {
      const { changes } = db.run('delete from transactions where id = ?', [id]);
      if (!changes) throw new FriendlyError('No encontramos ese elemento');
    },

    async getPeriodTotal(type) {
      return sumAmounts(weekRows(type));
    },

    async getWeeklySeries(type) {
      return buildWeeklySeries(weekRows(type));
    },
  };
}

interface SubRow {
  id: string;
  name: string;
  icon: string;
  cost: number;
  status: string;
  plan: string;
  next_charge_at: string;
}

function toSubscription(row: SubRow): Subscription {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    cost: row.cost,
    status: row.status as SubscriptionStatus,
    plan: row.plan as SubscriptionPlan,
    nextChargeAt: parseLocalDate(row.next_charge_at).toISOString(),
  };
}

const SUB_SELECT = 'select id, name, icon, cost, status, plan, next_charge_at from subscriptions';

function createLocalSubscriptionRepository(deps: LocalDeps): SubscriptionRepository {
  const { db } = deps;
  const byId = (id: string): Subscription => {
    const row = db.get<SubRow>(`${SUB_SELECT} where id = ?`, [id]);
    if (!row) throw new FriendlyError('No encontramos esa suscripción');
    return toSubscription(row);
  };
  return {
    async list() {
      return db
        .all<SubRow>(SUB_SELECT)
        .map(toSubscription)
        .sort((a, b) => a.nextChargeAt.localeCompare(b.nextChargeAt) || collate(a.name, b.name));
    },

    async create({ name, icon, cost, status, plan, firstChargeAt }) {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError('Ingresa un nombre');
      if (cleanName.length > 60) throw new FriendlyError('El nombre es demasiado largo');
      if (!validateEmoji(icon)) throw new FriendlyError('Elige un solo emoji');
      if (!Number.isInteger(cost) || cost <= 0) {
        throw new FriendlyError('El costo debe ser un entero mayor que 0');
      }
      if (!PLANS.includes(plan)) throw new FriendlyError('Elige un plan válido');
      if (!STATUSES.includes(status)) throw new FriendlyError('Elige un estado válido');
      const id = newId();
      const next = firstChargeAt ?? toLocalDateString(addPlanPeriod(new Date(), plan));
      db.run(
        `insert into subscriptions (id, name, icon, cost, status, plan, next_charge_at, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, cleanName, icon, cost, status, plan, next, nowIso()],
      );
      return byId(id);
    },

    async markPaid(id) {
      const row = db.get<SubRow>(`${SUB_SELECT} where id = ?`, [id]);
      if (!row) throw new FriendlyError('No encontramos esa suscripción');
      const next = nextChargeAfterPayment(
        parseLocalDate(row.next_charge_at),
        row.plan as SubscriptionPlan,
        new Date(),
      );
      db.run('update subscriptions set next_charge_at = ? where id = ?', [
        toLocalDateString(next),
        id,
      ]);
      return byId(id);
    },

    async getMonthlyCost() {
      const rows = db.all<{ cost: number; plan: string }>(
        `select cost, plan from subscriptions where status = 'active'`,
      );
      return Math.round(
        rows.reduce((sum, r) => sum + monthlyEquivalent(r.cost, r.plan as SubscriptionPlan), 0),
      );
    },

    async delete(id) {
      const { changes } = db.run('delete from subscriptions where id = ?', [id]);
      if (!changes) throw new FriendlyError('No encontramos ese elemento');
    },
  };
}

interface GoalRow {
  id: string;
  name: string;
  icon: string;
  target_amount: number;
  current_amount: number;
}

function toGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    targetAmount: row.target_amount,
    currentAmount: row.current_amount,
    progressPercent: percent(row.current_amount, row.target_amount),
  };
}

const GOAL_SELECT = 'select id, name, icon, target_amount, current_amount from goals';

function createLocalGoalRepository(deps: LocalDeps): GoalRepository {
  const { db } = deps;
  const byId = (id: string): Goal => {
    const row = db.get<GoalRow>(`${GOAL_SELECT} where id = ?`, [id]);
    if (!row) throw new FriendlyError('No encontramos ese objetivo');
    return toGoal(row);
  };
  return {
    async list() {
      return db.all<GoalRow>(`${GOAL_SELECT} order by created_at asc, id asc`).map(toGoal);
    },

    async create({ name, icon, targetAmount, initialAmount }) {
      const cleanName = name.trim();
      if (!cleanName) throw new FriendlyError('Ingresa un nombre');
      if (cleanName.length > 60) throw new FriendlyError('El nombre es demasiado largo');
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
      const id = newId();
      db.run(
        `insert into goals (id, name, icon, target_amount, current_amount, created_at)
         values (?, ?, ?, ?, ?, ?)`,
        [id, cleanName, icon, targetAmount, initialAmount, nowIso()],
      );
      return byId(id);
    },

    async contribute(id, amount) {
      if (!Number.isInteger(amount) || amount <= 0) {
        throw new FriendlyError('El abono debe ser un entero mayor que 0');
      }
      const row = db.get<GoalRow>(`${GOAL_SELECT} where id = ?`, [id]);
      if (!row) throw new FriendlyError('No encontramos ese objetivo');
      db.run('update goals set current_amount = ? where id = ?', [
        applyContribution(row.current_amount, row.target_amount, amount),
        id,
      ]);
      return byId(id);
    },

    async delete(id) {
      const { changes } = db.run('delete from goals where id = ?', [id]);
      if (!changes) throw new FriendlyError('No encontramos ese elemento');
    },
  };
}

interface SettingsRow {
  currency: string;
  language: string;
  appearance: string;
  limit_enabled: number;
  limit_amount: number;
  limit_period: string;
  notify_subscriptions: number;
  notify_goals: number;
  notify_email: number;
}

function toSettings(row: SettingsRow): UserSettings {
  return {
    currency: row.currency === 'USD' ? 'USD' : 'CRC',
    language: row.language as UserSettings['language'],
    appearance: row.appearance as UserSettings['appearance'],
    spendingLimit: {
      enabled: row.limit_enabled === 1,
      amount: row.limit_amount,
      period: row.limit_period as UserSettings['spendingLimit']['period'],
    },
    notifications: {
      subscriptions: row.notify_subscriptions === 1,
      goals: row.notify_goals === 1,
      email: row.notify_email === 1,
    },
  };
}

function createLocalSettingsRepository(deps: LocalDeps): SettingsRepository {
  const { db, userId } = deps;
  const readProfile = (): UserProfile => {
    const row = db.get<{
      id: string;
      full_name: string;
      username: string;
      email: string;
      phone: string | null;
    }>('select id, full_name, username, email, phone from profile limit 1');
    if (!row) throw new FriendlyError('No encontramos tu perfil');
    return {
      id: row.id,
      fullName: row.full_name,
      username: row.username,
      email: row.email,
      phone: row.phone,
    };
  };
  const readSettings = (): UserSettings => {
    const row = db.get<SettingsRow>('select * from settings where id = 1');
    if (!row) throw new FriendlyError('No encontramos tus ajustes');
    return toSettings(row);
  };

  return {
    async getProfile() {
      return readProfile();
    },

    async updateProfile(patch) {
      const sets: string[] = [];
      const params: SqlValue[] = [];
      if (patch.fullName !== undefined) {
        sets.push('full_name = ?');
        params.push(patch.fullName);
      }
      if (patch.username !== undefined) {
        sets.push('username = ?');
        params.push(patch.username);
      }
      if (patch.phone !== undefined) {
        sets.push('phone = ?');
        params.push(patch.phone);
      }
      if (patch.email !== undefined) {
        const email = patch.email.trim().toLowerCase();
        if (!deps.changeEmail) throw new FriendlyError('No pudimos cambiar el correo');
        deps.changeEmail(userId, email); // falla si otra cuenta de este teléfono ya lo usa
        sets.push('email = ?');
        params.push(email);
      }
      if (sets.length > 0) {
        db.run(`update profile set ${sets.join(', ')}, updated_at = ?`, [...params, nowIso()]);
      }
      return readProfile();
    },

    async getSettings() {
      return readSettings();
    },

    async updateSettings(patch) {
      const limit = patch.spendingLimit;
      const notifications = patch.notifications;
      const columns: Record<string, string | number | boolean | undefined> = {
        currency: patch.currency,
        language: patch.language,
        appearance: patch.appearance,
        limit_enabled: limit?.enabled,
        limit_amount: limit?.amount,
        limit_period: limit?.period,
        notify_subscriptions: notifications?.subscriptions,
        notify_goals: notifications?.goals,
        notify_email: notifications?.email,
      };
      const entries = Object.entries(columns).filter(([, v]) => v !== undefined);
      if (entries.length > 0) {
        const sets = entries.map(([k]) => `${k} = ?`);
        const params = entries.map(([, v]) => (typeof v === 'boolean' ? (v ? 1 : 0) : v!));
        db.run(`update settings set ${sets.join(', ')}, updated_at = ? where id = 1`, [
          ...params,
          nowIso(),
        ]);
      }
      return readSettings();
    },

    async deleteAccount() {
      deps.deleteUser?.();
    },
  };
}

export interface LocalRepos {
  accounts: AccountRepository;
  categories: CategoryRepository;
  transactions: TransactionRepository;
  subscriptions: SubscriptionRepository;
  goals: GoalRepository;
  settings: SettingsRepository;
}

export function createLocalRepositories(deps: LocalDeps): LocalRepos {
  return {
    accounts: createLocalAccountRepository(deps),
    categories: createLocalCategoryRepository(deps),
    transactions: createLocalTransactionRepository(deps),
    subscriptions: createLocalSubscriptionRepository(deps),
    goals: createLocalGoalRepository(deps),
    settings: createLocalSettingsRepository(deps),
  };
}
