/**
 * Contexto de datos locales: qué usuario está activo, su base SQLite y los repositorios que la usan. Sin React Native:
 * la app inyecta cómo abrir/borrar el archivo (`LocalRuntime`) y las pruebas inyectan `node:sqlite`.
 */
import type { Repositories } from '../repositories';
import { FriendlyError } from '../shared/errors';
import type { SqlDriver } from './driver';
import { newId, nowIso } from './ids';
import { createLocalRepositories, type LocalRepos } from './repositories';
import { migrate } from './schema';

export interface LocalRuntime {
  openDb(userId: string): SqlDriver;
  deleteDbFile(userId: string): void;
  /** Nombre con el que se registró (para el perfil inicial). */
  userName?(userId: string): string | undefined;
  changeEmail?(userId: string, email: string): void;
  deleteUser?(userId: string): void;
}

export interface ActiveLocal {
  userId: string;
  email: string;
  db: SqlDriver;
  repos: LocalRepos;
}

export interface LocalContext {
  activate(user: { userId: string; email: string } | null): void;
  getActive(): ActiveLocal | null;
  /** Repositorios de datos que delegan en el usuario activo (para `getRepositories()`). */
  proxy(): Pick<
    Repositories,
    'accounts' | 'categories' | 'transactions' | 'subscriptions' | 'goals' | 'settings'
  >;
}

const DEFAULT_CATEGORIES: readonly [string, string][] = [
  ['Alimentación', '☕'],
  ['Transporte', '🚗'],
  ['Entretenimiento', '🎬'],
  ['Compras', '🛒'],
  ['Salud', '🩺'],
  ['Educación', '🎓'],
  ['Hogar', '🏠'],
  ['Otros', '📦'],
];

/** Primera vez de un usuario en este teléfono: perfil, ajustes y categorías por defecto. */
export function ensureDefaults(
  db: SqlDriver,
  user: { userId: string; email: string; name?: string },
): void {
  if (db.get('select 1 as x from profile limit 1')) return;
  const ts = nowIso();
  const local = (user.email.split('@')[0] ?? '').toLowerCase().replace(/[^a-z0-9._]/g, '');
  const username = local.length >= 3 ? local.slice(0, 30) : `usuario.${local}`;
  db.transaction(() => {
    db.run(
      'insert into profile (id, full_name, username, email, phone, updated_at) values (?, ?, ?, ?, null, ?)',
      [user.userId, user.name || username, username, user.email, ts],
    );
    db.run('insert into settings (id, updated_at) values (1, ?)', [ts]);
    for (const [name, icon] of DEFAULT_CATEGORIES) {
      db.run('insert into categories (id, name, icon, created_at) values (?, ?, ?, ?)', [
        newId(),
        name,
        icon,
        ts,
      ]);
    }
  });
}

export function createLocalContext(runtime: LocalRuntime): LocalContext {
  let active: ActiveLocal | null = null;

  const requireActive = (): ActiveLocal => {
    if (!active) throw new FriendlyError('Tu sesión expiró, inicia sesión de nuevo');
    return active;
  };

  function activate(user: { userId: string; email: string } | null) {
    if (active && user && active.userId === user.userId) return;
    if (active) {
      active.db.close();
      active = null;
    }
    if (!user) return;
    const db = runtime.openDb(user.userId);
    migrate(db);
    ensureDefaults(db, { ...user, name: runtime.userName?.(user.userId) });
    const repos = createLocalRepositories({
      db,
      userId: user.userId,
      changeEmail: runtime.changeEmail,
      deleteUser: () => {
        const id = user.userId;
        if (active?.userId === id) {
          active.db.close();
          active = null;
        }
        runtime.deleteDbFile(id);
        runtime.deleteUser?.(id);
      },
    });
    active = { userId: user.userId, email: user.email, db, repos };
  }

  function delegate<K extends keyof LocalRepos>(name: K): LocalRepos[K] {
    return new Proxy({} as LocalRepos[K], {
      get:
        (_t, prop) =>
        async (...args: unknown[]) => {
          const repo = requireActive().repos[name] as unknown as Record<
            string,
            (...a: unknown[]) => unknown
          >;
          return repo[prop as string]!(...args);
        },
    });
  }
  const proxied = {
    accounts: delegate('accounts'),
    categories: delegate('categories'),
    transactions: delegate('transactions'),
    subscriptions: delegate('subscriptions'),
    goals: delegate('goals'),
    settings: delegate('settings'),
  };

  return {
    activate,
    getActive: () => active,
    proxy: () => proxied,
  };
}
