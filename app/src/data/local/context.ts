/**
 * Contexto de datos locales: qué usuario está activo, su base SQLite y los repositorios que la usan. Sin React Native:
 * la app inyecta cómo abrir/borrar el archivo (`LocalRuntime`) y las pruebas inyectan `node:sqlite`.
 */
import { FriendlyError } from '../supabase/errors';
import type { Repositories } from '../repositories';
import type { SqlDriver } from './driver';
import { nowIso } from './ids';
import { createLocalRepositories, type LocalRepos } from './repositories';
import { migrate } from './schema';

export interface LocalRuntime {
  openDb(userId: string): SqlDriver;
  deleteDbFile(userId: string): void;
  changeEmail?(email: string): Promise<void>;
  deleteRemoteAccount?(): Promise<void>;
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
  /** Se llama tras cada escritura local (el motor de sincronización la programa). */
  setWriteHook(fn: (() => void) | null): void;
  /** Repositorios de datos que delegan en el usuario activo (para `getRepositories()`). */
  proxy(): Pick<
    Repositories,
    'accounts' | 'categories' | 'transactions' | 'subscriptions' | 'goals' | 'settings'
  >;
}

/** Perfil y ajustes por defecto si la descarga inicial no los trajo (no debería pasar: los crea el servidor). */
export function ensureDefaults(db: SqlDriver, user: { userId: string; email: string }): void {
  const ts = nowIso();
  if (!db.get('select 1 as x from profile limit 1')) {
    const local = user.email.split('@')[0] ?? '';
    db.run(
      'insert into profile (id, full_name, username, email, phone, updated_at) values (?, ?, ?, ?, null, ?)',
      [user.userId, local, local, user.email, ts],
    );
  }
  if (!db.get('select 1 as x from settings where id = 1')) {
    db.run('insert into settings (id, updated_at) values (1, ?)', [ts]);
  }
}

export function createLocalContext(runtime: LocalRuntime): LocalContext {
  let active: ActiveLocal | null = null;
  let writeHook: (() => void) | null = null;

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
    const repos = createLocalRepositories({
      db,
      userId: user.userId,
      onWrite: () => writeHook?.(),
      changeEmail: runtime.changeEmail,
      deleteRemoteAccount: runtime.deleteRemoteAccount,
      wipeLocal: () => {
        const id = user.userId;
        if (active?.userId === id) {
          active.db.close();
          active = null;
        }
        runtime.deleteDbFile(id);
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
    setWriteHook: (fn) => {
      writeHook = fn;
    },
    proxy: () => proxied,
  };
}
