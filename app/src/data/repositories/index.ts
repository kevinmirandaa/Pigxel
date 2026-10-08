import type {
  OtpPurpose,
  SignUpResult,
  Account,
  AuthSession,
  Category,
  Emoji,
  Goal,
  Id,
  SeriesPoint,
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
  Transaction,
  TransactionFilterType,
  TransactionType,
  UserProfile,
  UserSettings,
} from '../models';

export interface AuthRepository {
  getSession(): Promise<AuthSession | null>;
  /**
   * Crea la cuenta. Con "Confirm email" activo NO hay sesión hasta verificar el código (`verifyCode` con
   * `purpose: 'signup'`); sin confirmación (pruebas antiguas) devuelve la sesión directamente.
   */
  signUp(input: { name: string; email: string; password: string }): Promise<SignUpResult>;
  /**
   * Solo contraseña, SIN código (uso interno y pruebas de integración). La app usa `requestLoginCode` + `verifyCode`.
   */
  signIn(input: { email: string; password: string }): Promise<AuthSession>;
  /**
   * Inicio de sesión paso 1: comprueba correo + contraseña, DESCARTA esa sesión (local) y envía el código al correo.
   * Devuelve el propósito del código: `login`, o `signup` si el correo aún no estaba confirmado (se reenvía el
   * código de confirmación). Una contraseña incorrecta nunca llega a pedir código.
   */
  requestLoginCode(input: { email: string; password: string }): Promise<'login' | 'signup'>;
  /** Verifica el código del correo (registro o inicio de sesión) y devuelve la sesión: recién aquí hay sesión en la app. */
  verifyCode(input: {
    email: string;
    code: string;
    purpose: Exclude<OtpPurpose, 'recovery'>;
  }): Promise<AuthSession>;
  /** Reenvía el código del propósito indicado (Supabase limita el reenvío a ~1 por minuto). */
  resendCode(input: { email: string; purpose: OtpPurpose }): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  verifyResetCode(input: { email: string; code: string }): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  /** Cambio desde Ajustes: verifica la contraseña actual antes de aplicar la nueva. */
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<void>;
  /** Devuelve la función para cancelar la suscripción. */
  onAuthStateChange(listener: (session: AuthSession | null) => void): () => void;
}

export interface AccountRepository {
  list(): Promise<Account[]>;
  create(input: {
    name: string;
    icon: Emoji;
    initialAmount: number;
    /** Subtítulo opcional de la fila (ej. "Banco de Costa Rica"). */
    description?: string | null;
  }): Promise<Account>;
  getTotalBalance(): Promise<number>;
  /**
   * Elimina la cuenta. Sus movimientos se eliminan también (`on delete cascade`): avisa antes con
   * `countTransactions`.
   */
  delete(id: Id): Promise<void>;
  /** Movimientos que se perderían al borrar la cuenta. */
  countTransactions(id: Id): Promise<number>;
}

export interface CategoryRepository {
  list(): Promise<Category[]>;
  create(input: { name: string; icon: Emoji }): Promise<Category>;
  /** Elimina la categoría; sus movimientos se conservan y quedan "Sin categoría" (`on delete set null`). */
  delete(id: Id): Promise<void>;
  /** Movimientos que quedarían sin categoría. */
  countTransactions(id: Id): Promise<number>;
}

export interface TransactionFilter {
  type?: TransactionFilterType;
  search?: string;
  limit?: number;
}

export interface CreateTransactionInput {
  type: TransactionType;
  amount: number;
  title: string;
  accountId: Id;
  categoryId: Id | null;
  /** Emoji propio (opcional). Sin él, la fila usa el de su categoría. */
  icon?: string;
}

export interface TransactionRepository {
  list(filter?: TransactionFilter): Promise<Transaction[]>;
  create(input: CreateTransactionInput): Promise<Transaction>;
  /** Elimina un movimiento; el saldo de su cuenta se recalcula (saldo = inicial + movimientos). */
  delete(id: Id): Promise<void>;
  /** Total del periodo para el encabezado de Actividad. */
  getPeriodTotal(type: TransactionType): Promise<number>;
  /** Serie semanal (Lun–Dom) para la gráfica de Actividad. */
  getWeeklySeries(type: TransactionType): Promise<SeriesPoint[]>;
}

export interface SubscriptionRepository {
  list(): Promise<Subscription[]>;
  create(input: {
    name: string;
    icon: Emoji;
    cost: number;
    status: SubscriptionStatus;
    plan: SubscriptionPlan;
    /** Fecha del primer cobro ("2026-10-11"). Sin ella: hoy + 1 semana / mes / año según el plan. */
    firstChargeAt?: string;
  }): Promise<Subscription>;
  /**
   * Marca la suscripción como pagada: avanza su próxima fecha de cobro según el plan (nunca rebaja saldos;
   * el gasto lo crea quien llama). Devuelve la suscripción actualizada.
   */
  markPaid(id: Id): Promise<Subscription>;
  /** Suma de las suscripciones ACTIVAS normalizada a mensual (semanal ×52/12, anual ÷12), entera. */
  getMonthlyCost(): Promise<number>;
  delete(id: Id): Promise<void>;
}

export interface GoalRepository {
  list(): Promise<Goal[]>;
  create(input: {
    name: string;
    icon: Emoji;
    targetAmount: number;
    initialAmount: number;
  }): Promise<Goal>;
  /**
   * Abona al ahorro del objetivo (registro manual: NO mueve dinero de ninguna cuenta). Entero mayor que 0; el
   * ahorro nunca supera la meta. Devuelve el objetivo actualizado.
   */
  contribute(id: Id, amount: number): Promise<Goal>;
  delete(id: Id): Promise<void>;
}

export interface SettingsRepository {
  getProfile(): Promise<UserProfile>;
  updateProfile(patch: Partial<Omit<UserProfile, 'id'>>): Promise<UserProfile>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: Partial<UserSettings>): Promise<UserSettings>;
  /**
   * Elimina la cuenta y todos sus datos. En Supabase llama a la Edge Function `delete-account` (la despliega el
   * dueño del proyecto); si no existe lanza "Esta función aún no está disponible". El mock solo cierra sesión.
   */
  deleteAccount(): Promise<void>;
}

export interface Repositories {
  auth: AuthRepository;
  accounts: AccountRepository;
  categories: CategoryRepository;
  transactions: TransactionRepository;
  subscriptions: SubscriptionRepository;
  goals: GoalRepository;
  settings: SettingsRepository;
}
