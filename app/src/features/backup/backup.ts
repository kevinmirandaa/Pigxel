/**
 * Copia de respaldo manual (JSON legible) de los datos LOCALES del usuario. Sin React Native. Nunca incluye tokens,
 * contraseñas ni datos de otros usuarios. Importar REEMPLAZA los datos locales (lo que no esté en la copia se borra
 * y viaja a la nube como borrado) y deja todo marcado para subir.
 */
import { z } from 'zod';

import type { SqlDriver } from '../../data/local/driver';
import { nowIso } from '../../data/local/ids';
import { markDirty } from '../../data/local/repositories';
import { validateEmoji } from '../../lib/emoji';

export const BACKUP_VERSION = 1;

const emoji = z.string().refine(validateEmoji, 'Emoji no válido');
const iso = z.string().min(1);
const money = z.number().int().nonnegative();
const id = z.string().min(1).max(64);

const accountSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  description: z.string().max(120).nullable().default(null),
  icon: emoji,
  initial_amount: money,
  created_at: iso,
});
const categorySchema = z.object({
  id,
  name: z.string().trim().min(1).max(40),
  icon: emoji,
  created_at: iso,
});
const transactionSchema = z.object({
  id,
  account_id: id,
  category_id: id.nullable().default(null),
  type: z.enum(['income', 'expense']),
  title: z.string().max(120),
  amount: z.number().int().positive(),
  icon: emoji.nullable().default(null),
  occurred_at: iso,
  created_at: iso,
});
const subscriptionSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  icon: emoji,
  cost: money,
  status: z.enum(['active', 'inactive']),
  plan: z.enum(['weekly', 'monthly', 'yearly']),
  next_charge_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  created_at: iso,
});
const goalSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  icon: emoji,
  target_amount: z.number().int().positive(),
  current_amount: money,
  created_at: iso,
});
const profileSchema = z.object({
  full_name: z.string().max(120),
  username: z.string().max(60),
  phone: z.string().max(30).nullable().default(null),
});
const settingsSchema = z.object({
  currency: z.enum(['CRC', 'USD']),
  language: z.enum(['es', 'en', 'pt', 'fr', 'de']),
  appearance: z.enum(['light', 'dark', 'system']),
  limit_enabled: z.boolean(),
  limit_amount: money,
  limit_period: z.enum(['weekly', 'monthly']),
  notify_subscriptions: z.boolean(),
  notify_goals: z.boolean(),
  notify_email: z.boolean(),
});

export const backupSchema = z.object({
  app: z.literal('pigxel'),
  version: z.literal(BACKUP_VERSION),
  exportedAt: iso,
  profile: profileSchema.nullable().default(null),
  settings: settingsSchema.nullable().default(null),
  accounts: z.array(accountSchema),
  categories: z.array(categorySchema),
  transactions: z.array(transactionSchema),
  subscriptions: z.array(subscriptionSchema),
  goals: z.array(goalSchema),
});
export type BackupFile = z.infer<typeof backupSchema>;

type Row = Record<string, unknown>;

export function buildBackup(db: SqlDriver, now: Date = new Date()): BackupFile {
  const live = (table: string, cols: string, order: string): Row[] =>
    db.all<Row>(`select ${cols} from ${table} where deleted_at is null order by ${order}`);
  const profile = db.get<Row>('select full_name, username, phone from profile limit 1');
  const s = db.get<Row>('select * from settings where id = 1');
  return backupSchema.parse({
    app: 'pigxel',
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    profile: profile ?? null,
    settings: s
      ? {
          currency: s.currency,
          language: s.language,
          appearance: s.appearance,
          limit_enabled: s.limit_enabled === 1,
          limit_amount: s.limit_amount,
          limit_period: s.limit_period,
          notify_subscriptions: s.notify_subscriptions === 1,
          notify_goals: s.notify_goals === 1,
          notify_email: s.notify_email === 1,
        }
      : null,
    accounts: live(
      'accounts',
      'id, name, description, icon, initial_amount, created_at',
      'created_at, id',
    ),
    categories: live('categories', 'id, name, icon, created_at', 'created_at, id'),
    transactions: live(
      'transactions',
      'id, account_id, category_id, type, title, amount, icon, occurred_at, created_at',
      'occurred_at, id',
    ),
    subscriptions: live(
      'subscriptions',
      'id, name, icon, cost, status, plan, next_charge_at, created_at',
      'created_at, id',
    ),
    goals: live(
      'goals',
      'id, name, icon, target_amount, current_amount, created_at',
      'created_at, id',
    ),
  });
}

export const serializeBackup = (backup: BackupFile): string => JSON.stringify(backup, null, 2);

export class BackupError extends Error {}

/** Valida el archivo completo (estructura, tipos y referencias) ANTES de tocar nada. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('El archivo no es una copia de Pigxel válida');
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    throw new BackupError('El archivo no es una copia de Pigxel válida o es de otra versión');
  }
  const b = parsed.data;
  const accountIds = new Set(b.accounts.map((a) => a.id));
  const categoryIds = new Set(b.categories.map((c) => c.id));
  for (const t of b.transactions) {
    if (!accountIds.has(t.account_id))
      throw new BackupError('La copia está dañada: un movimiento sin cuenta');
    if (t.category_id && !categoryIds.has(t.category_id)) t.category_id = null;
  }
  const names = new Set<string>();
  for (const c of b.categories) {
    const key = c.name.trim().toLowerCase();
    if (names.has(key)) throw new BackupError('La copia está dañada: categorías repetidas');
    names.add(key);
  }
  return b;
}

const TABLES = ['transactions', 'accounts', 'categories', 'subscriptions', 'goals'] as const;

/** Reemplaza los datos locales por los de la copia (atómico) y deja todo pendiente de subir. */
export function restoreBackup(db: SqlDriver, backup: BackupFile, userId: string): void {
  db.transaction(() => {
    const ts = nowIso();
    // Lo que existe y no está en la copia se borra (lógicamente, para que el borrado llegue a la nube).
    for (const table of TABLES) {
      const existing = db.all<{ id: string }>(`select id from ${table} where deleted_at is null`);
      for (const row of existing) {
        db.run(`update ${table} set deleted_at = ?, updated_at = ? where id = ?`, [ts, ts, row.id]);
        markDirty(db, table, row.id);
      }
    }
    const upsert = (table: string, cols: string[], values: (string | number | null)[]) => {
      const updates = cols
        .filter((c) => c !== 'id')
        .map((c) => `${c} = excluded.${c}`)
        .concat(['deleted_at = null', 'updated_at = excluded.updated_at']);
      db.run(
        `insert into ${table} (${cols.join(', ')}, updated_at) values (${cols.map(() => '?').join(', ')}, ?)
         on conflict(id) do update set ${updates.join(', ')}`,
        [...values, ts],
      );
    };
    for (const a of backup.accounts) {
      upsert(
        'accounts',
        ['id', 'name', 'description', 'icon', 'initial_amount', 'created_at'],
        [a.id, a.name, a.description, a.icon, a.initial_amount, a.created_at],
      );
      markDirty(db, 'accounts', a.id);
    }
    for (const c of backup.categories) {
      upsert(
        'categories',
        ['id', 'name', 'icon', 'created_at'],
        [c.id, c.name, c.icon, c.created_at],
      );
      markDirty(db, 'categories', c.id);
    }
    for (const t of backup.transactions) {
      upsert(
        'transactions',
        [
          'id',
          'account_id',
          'category_id',
          'type',
          'title',
          'amount',
          'icon',
          'occurred_at',
          'created_at',
        ],
        [
          t.id,
          t.account_id,
          t.category_id,
          t.type,
          t.title,
          t.amount,
          t.icon,
          t.occurred_at,
          t.created_at,
        ],
      );
      markDirty(db, 'transactions', t.id);
    }
    for (const s of backup.subscriptions) {
      upsert(
        'subscriptions',
        ['id', 'name', 'icon', 'cost', 'status', 'plan', 'next_charge_at', 'created_at'],
        [s.id, s.name, s.icon, s.cost, s.status, s.plan, s.next_charge_at, s.created_at],
      );
      markDirty(db, 'subscriptions', s.id);
    }
    for (const g of backup.goals) {
      upsert(
        'goals',
        ['id', 'name', 'icon', 'target_amount', 'current_amount', 'created_at'],
        [g.id, g.name, g.icon, g.target_amount, g.current_amount, g.created_at],
      );
      markDirty(db, 'goals', g.id);
    }
    if (backup.profile) {
      db.run('update profile set full_name = ?, username = ?, phone = ?, updated_at = ?', [
        backup.profile.full_name,
        backup.profile.username,
        backup.profile.phone,
        ts,
      ]);
      markDirty(db, 'profiles', userId);
    }
    if (backup.settings) {
      const s = backup.settings;
      db.run(
        `update settings set currency = ?, language = ?, appearance = ?, limit_enabled = ?, limit_amount = ?,
           limit_period = ?, notify_subscriptions = ?, notify_goals = ?, notify_email = ?, updated_at = ? where id = 1`,
        [
          s.currency,
          s.language,
          s.appearance,
          s.limit_enabled ? 1 : 0,
          s.limit_amount,
          s.limit_period,
          s.notify_subscriptions ? 1 : 0,
          s.notify_goals ? 1 : 0,
          s.notify_email ? 1 : 0,
          ts,
        ],
      );
      markDirty(db, 'user_settings', userId);
    }
  });
}
