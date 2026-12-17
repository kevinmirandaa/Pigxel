/**
 * Cuentas LOCALES: viven solo en este teléfono. No hay servidor, así que no hay "olvidé mi contraseña": la
 * contraseña se guarda como hash con sal y no se puede recuperar. Sin React Native (el hash se inyecta).
 */
import type { AuthSession } from '../models';
import type { AuthRepository } from '../repositories';
import { FriendlyError } from '../shared/errors';
import type { SqlDriver } from './driver';
import { newId, nowIso } from './ids';

export interface PasswordHasher {
  newSalt(): string;
  hash(password: string, salt: string): Promise<string>;
}

export interface LocalAuth extends AuthRepository {
  changeEmail(userId: string, email: string): void;
  deleteUser(userId: string): void;
  userName(userId: string): string | undefined;
}

interface UserRow {
  id: string;
  email: string;
  salt: string;
  password_hash: string;
}

const INVALID = 'Correo o contraseña incorrectos';
const TAKEN = 'Ya existe una cuenta con ese correo';
const EXPIRED = 'Tu sesión expiró, inicia sesión de nuevo';
const normalize = (email: string): string => email.trim().toLowerCase();

export function createLocalAuth(db: SqlDriver, hasher: PasswordHasher): LocalAuth {
  const listeners = new Set<(session: AuthSession | null) => void>();
  const byEmail = (email: string) =>
    db.get<UserRow>('select * from users where email = ?', [normalize(email)]);

  const current = (): AuthSession | null => {
    const row = db.get<UserRow>(
      'select u.* from session s join users u on u.id = s.user_id where s.id = 1',
    );
    return row ? { userId: row.id, email: row.email } : null;
  };

  const open = (session: AuthSession | null): void => {
    db.run('delete from session');
    if (session) db.run('insert into session (id, user_id) values (1, ?)', [session.userId]);
    for (const listener of listeners) listener(session);
  };

  return {
    async getSession() {
      return current();
    },

    async signUp({ name, email, password }) {
      if (byEmail(email)) throw new FriendlyError(TAKEN);
      const salt = hasher.newSalt();
      const passwordHash = await hasher.hash(password, salt);
      const session = { userId: newId(), email: normalize(email) };
      db.run(
        'insert into users (id, email, name, salt, password_hash, created_at) values (?, ?, ?, ?, ?, ?)',
        [session.userId, session.email, name.trim(), salt, passwordHash, nowIso()],
      );
      open(session);
      return session;
    },

    async signIn({ email, password }) {
      const user = byEmail(email);
      if (!user || (await hasher.hash(password, user.salt)) !== user.password_hash) {
        throw new FriendlyError(INVALID);
      }
      const session = { userId: user.id, email: user.email };
      open(session);
      return session;
    },

    async signOut() {
      open(null);
    },

    async changePassword({ currentPassword, newPassword }) {
      const session = current();
      const user = session && byEmail(session.email);
      if (!user) throw new FriendlyError(EXPIRED);
      if ((await hasher.hash(currentPassword, user.salt)) !== user.password_hash) {
        throw new FriendlyError('La contraseña actual es incorrecta');
      }
      if (currentPassword === newPassword) {
        throw new FriendlyError('La nueva contraseña debe ser diferente a la actual');
      }
      const salt = hasher.newSalt();
      db.run('update users set salt = ?, password_hash = ? where id = ?', [
        salt,
        await hasher.hash(newPassword, salt),
        user.id,
      ]);
    },

    onAuthStateChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    changeEmail(userId, email) {
      const owner = byEmail(email);
      if (owner && owner.id !== userId) throw new FriendlyError(TAKEN);
      db.run('update users set email = ? where id = ?', [normalize(email), userId]);
    },

    deleteUser(userId) {
      db.run('delete from session where user_id = ?', [userId]);
      db.run('delete from users where id = ?', [userId]);
    },

    userName(userId) {
      return db.get<{ name: string }>('select name from users where id = ?', [userId])?.name;
    },
  };
}
