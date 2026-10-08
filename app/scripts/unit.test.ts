/// <reference types="node" />
/**
 * Pruebas unitarias (sin red ni React Native): npm run test:unit
 * Cubre: validación de emoji, soporte por versión del sistema, búsqueda, semana y mapeadores.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { emojiCatalog } from '../src/design-system/emoji/data';
import {
  buildIndex,
  normalize,
  searchEmojis,
  supportedOnly,
} from '../src/design-system/emoji/search';
import { maxEmojiVersion } from '../src/design-system/emoji/support';
import { countGraphemes, isSingleEmoji, validateEmoji } from '../src/lib/emoji';
import { toFriendlyError } from '../src/data/supabase/errors';
import { pendingSignOutWarning, relativeTime, syncSubtitle } from '../src/features/sync/status';
import {
  accountFromRow,
  categoryFromRow,
  profileFromRow,
  settingsFromRow,
  settingsPatchToRow,
  transactionFromRow,
  type TransactionWithCategory,
} from '../src/data/supabase/mappers';
import {
  WEEK_LABELS,
  buildWeeklySeries,
  monthRange,
  periodRange,
  sumAmounts,
  weekRange,
  weekdayIndex,
} from '../src/data/supabase/week';
import { createRepositoriesFromClient } from '../src/data/supabase/factory';
import { goalFromRow, subscriptionFromRow } from '../src/data/supabase/mappers';
import { getHomeSummary } from '../src/features/accounts/homeSummary';
import { computeConsult, limitStatus } from '../src/features/consult/calc';
import { limitNotice } from '../src/features/consult/limitText';
import { isMissingIconColumn } from '../src/data/supabase/repositories/transactions';
import { getConsultContext } from '../src/features/consult/context';
import {
  addPlanPeriod,
  monthlyEquivalent,
  parseLocalDate,
  toLocalDateString,
} from '../src/lib/planPeriod';
import { percent } from '../src/lib/utils';
import type { Repositories } from '../src/data/repositories';
import { monotonePath } from '../src/design-system/components/lineChartMath';
import { lightColors as colors } from '../src/design-system/tokens/colors';
import { layout } from '../src/design-system/tokens/spacing';
import {
  authPasswordSchema,
  forgotPasswordSchema,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
  verifyCodeSchema,
} from '../src/features/auth/schemas';
import {
  RESEND_SECONDS,
  countdownEnd,
  formatCountdown,
  remainingSeconds,
} from '../src/lib/countdown';
import { OTP_LENGTH, isOtpComplete, parseOtpInput } from '../src/lib/otp';
import {
  ALL_SCREENS,
  EXTRA_SCREENS,
  ROUTED_SCREENS,
  SCREEN_GROUPS,
} from '../src/core/dev/screens-index';
import { IMPLEMENTED_SCREENS } from '../src/core/dev/screens-status';
import {
  computeBalance,
  defaultSelectedDay,
  filterByCategory,
  groupTransactionsByDay,
  netDailySeries,
  signedAmount,
  transactionSubtitle,
  NO_CATEGORY,
} from '../src/features/transactions/activity';
import { dayHeading, dayKey, formatLongDate, weekdayPosition } from '../src/lib/dates';
import { PLAN_LABEL } from '../src/features/subscriptions/labels';
import * as metrics from '../src/design-system/tokens/metrics';
import { ICON_REPLACEMENTS } from '../src/design-system/icons/iconTokens';

describe('validateEmoji', () => {
  const valid: [string, string][] = [
    ['🏛️', 'con selector de variación'],
    ['💵', 'simple'],
    ['👨‍👩‍👧‍👦', 'familia (ZWJ, 11 unidades UTF-16)'],
    ['👍🏽', 'tono de piel'],
    ['🇨🇷', 'bandera por país'],
    ['🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'bandera por etiquetas'],
    ['1️⃣', 'tecla'],
    ['☕', 'BMP sin VS16'],
    ['❤️', 'corazón con VS16'],
    ['🧑‍💻', 'persona programadora'],
  ];
  for (const [emoji, label] of valid) {
    it(`acepta ${label}`, () => assert.equal(validateEmoji(emoji), true, emoji));
  }

  const invalid: [string, string][] = [
    ['', 'vacío'],
    ['a', 'letra'],
    ['😀😀', 'dos emojis'],
    ['😀a', 'emoji + letra'],
    ['abc', 'texto'],
    ['😀‍', 'ZWJ colgante'],
    ['12', 'dígitos'],
    ['🇨', 'indicador regional suelto'],
    ['x'.repeat(20), 'demasiado largo'],
  ];
  for (const [text, label] of invalid) {
    it(`rechaza ${label}`, () => assert.equal(validateEmoji(text), false, text));
  }

  it('isSingleEmoji y Intl.Segmenter coinciden en los válidos', () => {
    for (const [emoji] of valid) {
      assert.equal(isSingleEmoji(emoji), true, emoji);
      const g = countGraphemes(emoji);
      if (g !== null) assert.equal(g, 1, `${emoji} debe ser 1 grafema`);
    }
  });

  it('todo el catálogo del selector pasa la validación', () => {
    const bad = emojiCatalog.filter((e) => !validateEmoji(e.e)).map((e) => e.e);
    assert.deepEqual(bad, []);
  });
});

describe('maxEmojiVersion', () => {
  it('iOS compara versión mayor/menor como enteros', () => {
    assert.equal(maxEmojiVersion({ os: 'ios', version: '18.3' }), 15.1);
    assert.equal(maxEmojiVersion({ os: 'ios', version: '18.4' }), 16);
    assert.equal(maxEmojiVersion({ os: 'ios', version: '18.10' }), 16);
    assert.equal(maxEmojiVersion({ os: 'ios', version: '26.0' }), 16);
    assert.equal(maxEmojiVersion({ os: 'ios', version: '26.4.1' }), 17);
    assert.equal(maxEmojiVersion({ os: 'ios', version: '12.0' }), 11);
  });
  it('Android por nivel de API', () => {
    assert.equal(maxEmojiVersion({ os: 'android', version: 28 }), 11);
    assert.equal(maxEmojiVersion({ os: 'android', version: 33 }), 14);
    assert.equal(maxEmojiVersion({ os: 'android', version: 36 }), 16);
    assert.equal(maxEmojiVersion({ os: 'android', version: 21 }), 5);
  });
  it('web no filtra', () => assert.equal(maxEmojiVersion({ os: 'web', version: 1 }), Infinity));
});

describe('búsqueda de emoji', () => {
  const index = buildIndex(emojiCatalog);
  it('normaliza acentos y mayúsculas', () => assert.equal(normalize('  CAFÉ '), 'cafe'));
  it('encuentra por nombre en español sin acentos', () => {
    const found = searchEmojis(index, 'carrito', Infinity).map((e) => e.e);
    assert.ok(found.includes('🛒'), 'carrito → 🛒');
  });
  it('encuentra por palabra clave', () => {
    const found = searchEmojis(index, 'supermercado', Infinity).map((e) => e.e);
    assert.ok(found.includes('🛒'));
  });
  it('exige todas las palabras', () => {
    const found = searchEmojis(index, 'familia niño', Infinity).map((e) => e.e);
    assert.ok(found.length > 0);
    assert.equal(searchEmojis(index, 'carrito zzzz', Infinity).length, 0);
  });
  it('consulta vacía no devuelve nada', () => assert.deepEqual(searchEmojis(index, '  ', 99), []));
  it('oculta emojis más nuevos que el sistema', () => {
    const newest = emojiCatalog.filter((e) => e.v >= 17);
    assert.ok(newest.length > 0, 'hay emojis de la versión 17 en el catálogo');
    const visible = supportedOnly(index, 15.1);
    assert.ok(visible.every((e) => e.v <= 15.1));
    assert.ok(visible.length < index.length);
  });
});

describe('semana lunes–domingo', () => {
  it('weekdayIndex: lunes = 0, domingo = 6', () => {
    assert.equal(weekdayIndex(new Date(2026, 9, 5)), 0); // lunes 5 oct 2026
    assert.equal(weekdayIndex(new Date(2026, 9, 11)), 6); // domingo 11 oct 2026
  });
  it('weekRange desde un domingo y desde un lunes', () => {
    const fromSunday = weekRange(new Date(2026, 9, 11, 23, 59));
    assert.equal(fromSunday.start.getTime(), new Date(2026, 9, 5).getTime());
    assert.equal(fromSunday.end.getTime(), new Date(2026, 9, 12).getTime());
    const fromMonday = weekRange(new Date(2026, 9, 5, 0, 0, 1));
    assert.equal(fromMonday.start.getTime(), new Date(2026, 9, 5).getTime());
  });
  it('weekRange cruza el cambio de mes', () => {
    const r = weekRange(new Date(2026, 9, 1)); // jueves 1 oct 2026
    assert.equal(r.start.getTime(), new Date(2026, 8, 28).getTime());
    assert.equal(r.end.getTime(), new Date(2026, 9, 5).getTime());
  });
  it('la serie tiene 7 puntos y su suma es el total', () => {
    const rows = [
      { amount: 18_000, occurred_at: new Date(2026, 9, 5, 8, 24).toISOString() }, // lun
      { amount: 750, occurred_at: new Date(2026, 9, 5, 16, 0).toISOString() }, // lun
      { amount: 26_100, occurred_at: new Date(2026, 9, 9, 6, 38).toISOString() }, // vie
      { amount: 500, occurred_at: new Date(2026, 9, 11, 23, 59).toISOString() }, // dom
    ];
    const series = buildWeeklySeries(rows);
    assert.deepEqual(
      series.map((p) => p.label),
      [...WEEK_LABELS],
    );
    assert.equal(series[0]?.value, 18_750);
    assert.equal(series[4]?.value, 26_100);
    assert.equal(series[6]?.value, 500);
    assert.equal(
      series.reduce((t, p) => t + p.value, 0),
      sumAmounts(rows),
    );
  });
});

describe('mapeadores', () => {
  const tx = (over: Partial<TransactionWithCategory>): TransactionWithCategory => ({
    id: 't1',
    user_id: 'u1',
    account_id: 'a1',
    category_id: null,
    type: 'expense',
    title: '',
    amount: 100,
    occurred_at: '2026-10-05T14:24:00+00:00',
    created_at: '2026-10-05T14:24:00+00:00',
    category: null,
    ...over,
  });

  it('transacción con categoría', () => {
    const t = transactionFromRow(
      tx({ title: 'Supermercado', category_id: 'c1', category: { name: 'Compras', icon: '🛒' } }),
    );
    assert.equal(t.title, 'Supermercado');
    assert.equal(t.categoryLabel, 'Compras');
    assert.equal(t.icon, '🛒');
  });
  it('gasto sin categoría', () => {
    const t = transactionFromRow(tx({ title: 'Taxi' }));
    assert.equal(t.categoryLabel, 'Sin categoría');
    assert.equal(t.icon, '💸');
  });
  it('ingreso sin categoría', () => {
    const t = transactionFromRow(tx({ type: 'income', title: 'Salario' }));
    assert.equal(t.categoryLabel, 'Ingreso');
    assert.equal(t.icon, '💰');
  });
  it('emoji del movimiento: propio → categoría → por defecto (con y sin la columna)', () => {
    const cat = { name: 'Compras', icon: '🛒' };
    assert.equal(transactionFromRow(tx({ icon: '🎁', category: cat })).icon, '🎁');
    assert.equal(transactionFromRow(tx({ icon: null, category: cat })).icon, '🛒');
    assert.equal(
      transactionFromRow(tx({ category: cat })).icon,
      '🛒',
      'sin la columna (undefined)',
    );
    assert.equal(transactionFromRow(tx({ icon: '🍔' })).icon, '🍔', 'propio sin categoría');
    assert.equal(transactionFromRow(tx({ icon: null })).icon, '💸');
    assert.equal(transactionFromRow(tx({ type: 'income', icon: null })).icon, '💰');
  });
  it('isMissingIconColumn reconoce solo el error de columna inexistente', () => {
    assert.equal(
      isMissingIconColumn({ code: 'PGRST204', message: "Could not find the 'icon' column" }),
      true,
    );
    assert.equal(
      isMissingIconColumn({ code: '42703', message: 'column "icon" does not exist' }),
      true,
    );
    assert.equal(isMissingIconColumn({ code: '23514', message: 'check icon' }), false);
    assert.equal(isMissingIconColumn({ code: 'PGRST204', message: "column 'other'" }), false);
  });
  it('título vacío cae a la categoría', () => {
    const t = transactionFromRow(tx({ category: { name: 'Café', icon: '☕' } }));
    assert.equal(t.title, 'Café');
  });
  it('cuenta y categoría conservan el emoji exacto', () => {
    const acc = accountFromRow(
      {
        id: 'a',
        user_id: 'u',
        name: 'BCR',
        description: 'Banco de Costa Rica',
        icon: '🏛️',
        initial_amount: 20_000,
        created_at: '',
      },
      738_000,
    );
    assert.equal(acc.icon, '🏛️');
    assert.equal(acc.balance, 738_000);
    assert.equal(
      categoryFromRow({ id: 'c', user_id: 'u', name: 'Familia', icon: '👨‍👩‍👧‍👦', created_at: '' }).icon,
      '👨‍👩‍👧‍👦',
    );
  });
  it('perfil y ajustes (etapa 1)', () => {
    const p = profileFromRow({
      id: 'u',
      full_name: 'Kevin',
      username: 'kevin',
      email: 'k@x.com',
      phone: null,
      created_at: '',
      updated_at: '',
    });
    assert.equal(p.fullName, 'Kevin');
    const s = settingsFromRow({
      user_id: 'u',
      currency: 'CRC',
      language: 'es',
      appearance: 'system',
      limit_enabled: true,
      limit_amount: 300_000,
      limit_period: 'monthly',
      notify_subscriptions: true,
      notify_goals: true,
      notify_limit: true,
      notify_activity: false,
      notify_news: true,
      notify_email: true,
      updated_at: '',
    });
    assert.equal(s.spendingLimit.amount, 300_000);
    assert.deepEqual(settingsPatchToRow({ spendingLimit: { amount: 1 } }), { limit_amount: 1 });
  });
});

describe('errores amigables', () => {
  it('usa el mensaje específico del repositorio antes que el genérico', () => {
    const err = toFriendlyError(
      { code: '23505', message: 'duplicate key' },
      { '23505': 'Ya tienes una categoría con ese nombre' },
    );
    assert.equal(err.message, 'Ya tienes una categoría con ese nombre');
    assert.equal(toFriendlyError({ code: '23505' }).message, 'Ese dato ya existe');
  });
  it('mensaje genérico para errores desconocidos', () => {
    assert.equal(toFriendlyError(new Error('boom')).message, 'Algo salió mal. Intenta de nuevo.');
  });
});

describe('addPlanPeriod (próximo cobro)', () => {
  const ymd = (d: Date) => toLocalDateString(d);
  it('semanal: +7 días, también al cruzar mes y año', () => {
    assert.equal(ymd(addPlanPeriod(new Date(2026, 9, 6), 'weekly')), '2026-10-13');
    assert.equal(ymd(addPlanPeriod(new Date(2026, 9, 28), 'weekly')), '2026-11-04');
    assert.equal(ymd(addPlanPeriod(new Date(2026, 11, 29), 'weekly')), '2027-01-05');
  });
  it('mensual: 31 ene + 1 mes = 28 feb (29 en bisiesto)', () => {
    assert.equal(ymd(addPlanPeriod(new Date(2027, 0, 31), 'monthly')), '2027-02-28');
    assert.equal(ymd(addPlanPeriod(new Date(2028, 0, 31), 'monthly')), '2028-02-29');
  });
  it('mensual: 31 ago + 1 mes = 30 sep; dic → ene del año siguiente', () => {
    assert.equal(ymd(addPlanPeriod(new Date(2026, 7, 31), 'monthly')), '2026-09-30');
    assert.equal(ymd(addPlanPeriod(new Date(2026, 11, 15), 'monthly')), '2027-01-15');
    assert.equal(ymd(addPlanPeriod(new Date(2026, 9, 6), 'monthly')), '2026-11-06');
  });
  it('anual: 29 feb 2028 + 1 año = 28 feb 2029', () => {
    assert.equal(ymd(addPlanPeriod(new Date(2028, 1, 29), 'yearly')), '2029-02-28');
    assert.equal(ymd(addPlanPeriod(new Date(2026, 9, 6), 'yearly')), '2027-10-06');
  });
  it('no modifica la fecha original', () => {
    const from = new Date(2026, 9, 6);
    addPlanPeriod(from, 'monthly');
    assert.equal(ymd(from), '2026-10-06');
  });
  it('parseLocalDate / toLocalDateString son inversas (sin corrimiento por UTC)', () => {
    const d = parseLocalDate('2026-10-11');
    assert.equal(d.getDate(), 11);
    assert.equal(toLocalDateString(d), '2026-10-11');
    assert.equal(new Date(d.toISOString()).getDate(), 11);
  });
});

describe('costo mensual equivalente', () => {
  it('semanal ×52/12, anual ÷12, mensual igual', () => {
    assert.equal(Math.round(monthlyEquivalent(700, 'weekly') * 100) / 100, 3033.33);
    assert.equal(monthlyEquivalent(12_000, 'yearly'), 1_000);
    assert.equal(monthlyEquivalent(4_500, 'monthly'), 4_500);
  });
});

describe('progreso de objetivos', () => {
  it('20.000/100.000 = 20 y 350.000/600.000 = 58', () => {
    assert.equal(percent(20_000, 100_000), 20);
    assert.equal(percent(350_000, 600_000), 58);
  });
  it('tope en 100 y metas inválidas en 0', () => {
    assert.equal(percent(200, 100), 100);
    assert.equal(percent(5, 0), 0);
    assert.equal(percent(-5, 100), 0);
  });
  it('goalFromRow expone progressPercent y conserva el emoji', () => {
    const g = goalFromRow({
      id: 'g',
      user_id: 'u',
      name: 'Laptop',
      icon: '📌',
      target_amount: 600_000,
      current_amount: 350_000,
      created_at: '',
    });
    assert.equal(g.progressPercent, 58);
    assert.equal(g.icon, '📌');
  });
});

describe('subscriptionFromRow', () => {
  it('convierte la fecha "solo día" a medianoche local (el día no se corre)', () => {
    const s = subscriptionFromRow({
      id: 's',
      user_id: 'u',
      name: 'Spotify',
      icon: '💳',
      cost: 1_000,
      status: 'active',
      plan: 'monthly',
      next_charge_at: '2026-10-11',
      created_at: '',
    });
    assert.equal(new Date(s.nextChargeAt).getDate(), 11);
    assert.equal(s.plan, 'monthly');
  });
});

describe('rangos de periodo', () => {
  it('monthRange: mes calendario [1 → 1 del siguiente]', () => {
    const r = monthRange(new Date(2026, 9, 17, 12));
    assert.equal(r.start.getTime(), new Date(2026, 9, 1).getTime());
    assert.equal(r.end.getTime(), new Date(2026, 10, 1).getTime());
    assert.equal(monthRange(new Date(2026, 11, 31)).end.getTime(), new Date(2027, 0, 1).getTime());
  });
  it('periodRange elige semana o mes', () => {
    const now = new Date(2026, 9, 7);
    assert.equal(periodRange('weekly', now).start.getTime(), weekRange(now).start.getTime());
    assert.equal(periodRange('monthly', now).start.getTime(), monthRange(now).start.getTime());
  });
});

describe('computeConsult y limitStatus (límite por compra)', () => {
  const limit = { enabled: true, amount: 10_000, period: 'monthly' as const };

  it('saldo ¢830.000 − ¢700.000 = ¢130.000', () => {
    const r = computeConsult({ balance: 830_000, amount: 700_000 });
    assert.equal(r.remaining, 130_000);
    assert.equal(r.canAfford, true);
    assert.equal(r.exceeds, false);
  });
  it('monto mayor que el saldo → negativo y no alcanza (pero no se bloquea nada)', () => {
    const r = computeConsult({ balance: 830_000, amount: 900_000 });
    assert.equal(r.remaining, -70_000);
    assert.equal(r.canAfford, false);
  });
  it('monto igual al saldo → 0 y alcanza', () => {
    const r = computeConsult({ balance: 1_000, amount: 1_000 });
    assert.equal(r.remaining, 0);
    assert.equal(r.canAfford, true);
  });
  it('limitStatus: menor, IGUAL y mayor al límite', () => {
    assert.deepEqual(limitStatus(9_999, limit), { exceeds: false, over: 0 });
    assert.deepEqual(limitStatus(10_000, limit), { exceeds: false, over: 0 });
    assert.deepEqual(limitStatus(10_001, limit), { exceeds: true, over: 1 });
    assert.deepEqual(limitStatus(25_000, limit), { exceeds: true, over: 15_000 });
  });
  it('limitStatus: límite apagado, en 0 o ausente nunca avisa', () => {
    assert.equal(limitStatus(999_999, { ...limit, enabled: false }).exceeds, false);
    assert.equal(limitStatus(999_999, { ...limit, amount: 0 }).exceeds, false);
    assert.equal(limitStatus(999_999, null).exceeds, false);
    assert.equal(limitStatus(999_999, undefined).exceeds, false);
  });
  it('con aviso el límite nunca bloquea y el cálculo sigue', () => {
    const r = computeConsult({ balance: 500_000, amount: 50_000, limit });
    assert.equal(r.exceeds, true);
    assert.equal(r.over, 40_000);
    assert.equal(r.canAfford, true);
    assert.equal(r.remaining, 450_000);
  });
  it('entradas no numéricas no rompen el cálculo', () => {
    const r = computeConsult({ balance: 1_000, amount: Number.NaN, limit });
    assert.equal(r.remaining, 1_000);
    assert.equal(r.exceeds, false);
  });
  it('limitNotice: textos del aviso (y null si no supera)', () => {
    assert.equal(limitNotice(limitStatus(5_000, limit), 10_000), null);
    const n = limitNotice(limitStatus(14_500, limit), 10_000);
    assert.equal(n?.title, 'Esta compra supera tu límite de ¢10.000');
    assert.equal(n?.detail, '¢4.500 por encima');
  });
});

describe('getHomeSummary y getConsultContext (repositorios falsos)', () => {
  const fake = {
    accounts: {
      getTotalBalance: async () => 698_150,
      list: async () => [{ id: 'a' }, { id: 'b' }],
    },
    transactions: {
      list: async (f?: { limit?: number }) =>
        Array.from({ length: f?.limit ?? 0 }, (_, i) => ({ id: `t${i}` })),
    },
    subscriptions: { list: async () => [{ id: 's' }] },
    goals: { list: async () => [{ id: 'g1' }, { id: 'g2' }] },
    settings: {
      getSettings: async () => ({
        spendingLimit: { enabled: true, amount: 300_000, period: 'monthly' },
      }),
    },
  } as unknown as Repositories;

  it('getHomeSummary reúne saldo, cuentas, 3 recientes, suscripciones y objetivos', async () => {
    const s = await getHomeSummary(fake);
    assert.equal(s.totalBalance, 698_150);
    assert.equal(s.accounts.length, 2);
    assert.equal(s.recent.length, 3);
    assert.equal(s.subscriptions.length, 1);
    assert.equal(s.goals.length, 2);
  });
  it('getConsultContext trae saldo y límite por compra', async () => {
    const c = await getConsultContext(fake);
    assert.equal(c.balance, 698_150);
    assert.equal(c.limit.amount, 300_000);
  });
});

describe('createRepositoriesFromClient', () => {
  it('compone los 7 repositorios reales (ninguno pendiente)', () => {
    const repos = createRepositoriesFromClient({} as never);
    assert.deepEqual(Object.keys(repos).sort(), [
      'accounts',
      'auth',
      'categories',
      'goals',
      'settings',
      'subscriptions',
      'transactions',
    ]);
    const methods: Record<string, string[]> = {
      auth: ['getSession', 'signUp', 'signIn', 'signOut', 'changePassword', 'onAuthStateChange'],
      accounts: ['list', 'create', 'getTotalBalance'],
      categories: ['list', 'create'],
      transactions: ['list', 'create', 'delete', 'getPeriodTotal', 'getWeeklySeries'],
      subscriptions: ['list', 'create', 'getMonthlyCost'],
      goals: ['list', 'create'],
      settings: ['getProfile', 'updateProfile', 'getSettings', 'updateSettings'],
    };
    for (const [name, list] of Object.entries(methods)) {
      for (const m of list) {
        const repo = repos[name as keyof Repositories] as unknown as Record<string, unknown>;
        assert.equal(typeof repo[m], 'function', `${name}.${m}`);
      }
    }
  });
});

describe('gráfica: monotonePath', () => {
  const nums = (d: string) => (d.match(/-?\d+\.?\d*/g) ?? []).map(Number);

  it('vacío y un punto', () => {
    assert.equal(monotonePath([]), '');
    assert.equal(monotonePath([{ x: 3, y: 4 }]), 'M3 4');
  });
  it('pasa por todos los puntos y empieza/termina en los extremos', () => {
    const pts = [
      { x: 0, y: 90 },
      { x: 40, y: 70 },
      { x: 80, y: 30 },
      { x: 120, y: 50 },
    ];
    const d = monotonePath(pts);
    assert.ok(d.startsWith('M0.00 90.00'));
    const n = nums(d);
    assert.deepEqual(n.slice(-2), [120, 50]);
    for (const p of pts.slice(1)) {
      assert.ok(d.includes(`${p.x.toFixed(2)} ${p.y.toFixed(2)}`), `pasa por (${p.x}, ${p.y})`);
    }
  });
  it('no se sale del rango vertical de los datos (sin desborde en mesetas ni picos)', () => {
    const ys = [97, 97, 60, 32, 40, 97, 80];
    const pts = ys.map((y, i) => ({ x: i * 44, y }));
    const d = monotonePath(pts);
    const all = nums(d);
    // Las coordenadas Y son las posiciones impares tras la M inicial.
    const yValues = all.filter((_, i) => i % 2 === 1);
    assert.ok(Math.min(...yValues) >= 32 - 1e-6, `mínimo ${Math.min(...yValues)}`);
    assert.ok(Math.max(...yValues) <= 97 + 1e-6, `máximo ${Math.max(...yValues)}`);
  });
  it('serie constante → línea recta (sin ondulación)', () => {
    const pts = [0, 1, 2, 3].map((i) => ({ x: i * 40, y: 50 }));
    assert.ok(
      nums(monotonePath(pts))
        .filter((_, i) => i % 2 === 1)
        .every((y) => y === 50),
    );
  });
});

describe('tokens ↔ muestreo del Figma (docs/measurements.json)', () => {
  const measured = JSON.parse(
    readFileSync(join(__dirname, '../docs/measurements.json'), 'utf8'),
  ) as {
    samples: Record<string, string>;
    measures: Record<string, { w: number; h: number }[]>;
  };
  const pairs: [string, string][] = [
    ['card.fill', colors.card],
    ['card.border', colors.border],
    ['field.auth.fill', colors.fieldAuth],
    ['field.auth.border', colors.border],
    ['field.form.fill', colors.white],
    ['field.placeholder.color', colors.textPlaceholder],
    ['field.icon.color', colors.iconMuted],
    ['primaryButton.fill', colors.buttonPrimary],
    ['primaryButton.text.color', colors.buttonPrimaryText],
    ['segmented.fill', colors.segment],
    ['segmented.active.fill', colors.segmentActive],
    ['segmented.label.inactive', colors.textSecondary],
    ['search.fill', colors.search],
    ['emojiCircle.fill', colors.emojiCircle],
    ['emojiCircle.glyph.color', colors.iconMuted],
    ['headerIcon.fill', colors.headerIconBox],
    ['rowIcon.fill', colors.iconBox],
    ['detail.description.color', colors.textSecondary],
    ['divider.color', colors.divider],
    ['chevron.color', colors.chevron],
    ['toggle.on.fill', colors.toggleOn],
    ['toggle.off.fill', colors.toggleOff],
    ['toggle.knob.fill', colors.toggleKnob],
    ['progress.track', colors.progressTrack],
    ['progress.fill', colors.blue],
    ['goalAmount.blue', colors.blue],
    ['infoNote.fill', colors.infoNoteBg],
    ['infoNote.text.color', colors.infoNoteText],
    ['otp.cell.fill', colors.otpCell],
    ['amount.expense.color', colors.expense],
    ['amount.income.color', colors.income],
    ['chart.line.color', colors.chartLine],
    ['screen.auth.bg', colors.authBg],
  ];
  for (const [key, token] of pairs) {
    it(`${key} = ${token}`, () => {
      assert.ok(key in measured.samples, `falta la muestra ${key}`);
      assert.equal(measured.samples[key]?.toUpperCase(), token.toUpperCase());
    });
  }

  it('medidas: tarjeta 330×74, campo y botón 330×60, segmentado 253×48, buscador 351×53, tab bar 249×61', () => {
    const size = (k: string) => `${measured.measures[k]?.[0]?.w}×${measured.measures[k]?.[0]?.h}`;
    assert.equal(
      size('Tarjeta de fila 330×74 (Agregar)'),
      `${metrics.figmaReference.card.width}×${metrics.figmaReference.card.height}`,
    );
    assert.equal(
      size('Botón negro con flecha'),
      `${metrics.figmaReference.primaryButton.width}×${layout.primaryButton.height}`,
    );
    assert.equal(
      size('Campo en píldora (Agregar)'),
      `${metrics.figmaReference.contentWidth}×${layout.field.height}`,
    );
    assert.equal(size('Control segmentado (contenedor)'), `253×${layout.segmented.height}`);
    assert.equal(
      size('Buscador'),
      `${metrics.figmaReference.search.width}×${layout.search.height}`,
    );
    assert.equal(
      size('Tab bar (flotante, pantallas de detalle)'),
      `${layout.tabBar.width}×${layout.tabBar.height}`,
    );
    assert.equal(
      size('Tab bar · pestaña seleccionada'),
      `${layout.tabBar.activeWidth}×${layout.tabBar.height}`,
    );
    assert.equal(
      size('Círculo disparador de emoji'),
      `${layout.emojiTrigger.size}×${layout.emojiTrigger.size}`,
    );
    assert.equal(
      size('Ícono de encabezado (detalle)'),
      `${layout.headerIcon.size}×${layout.headerIcon.size}`,
    );
    assert.equal(size('Interruptor (encendido)'), `${layout.toggle.width}×${layout.toggle.height}`);
    assert.equal(size('Caja informativa (Límite)'), `${metrics.figmaReference.contentWidth}×89`);
    assert.equal(
      size('Gráfica de línea (imagen)'),
      `${metrics.figmaReference.chart.width}×${layout.chart.height}`,
    );
  });
});

describe('modelo de ancho responsivo (metrics)', () => {
  const WIDTHS = [360, 375, 390, 402, 430, 768];

  it('contenido = columna − 2 × margen (36); la columna nunca pasa de 440', () => {
    assert.equal(metrics.contentWidth(360), 288);
    assert.equal(metrics.contentWidth(375), 303);
    assert.equal(metrics.contentWidth(390), 318);
    assert.equal(metrics.contentWidth(402), 330, 'a 402 pt coincide con el ancho del Figma');
    assert.equal(metrics.contentWidth(430), 358);
    assert.equal(metrics.contentWidth(768), 368, 'iPad: columna de 440 centrada');
  });
  it('nunca hay desborde: contenido + 2 márgenes ≤ ancho de pantalla en todos los anchos', () => {
    for (const w of WIDTHS) {
      for (const margin of [
        metrics.SCREEN_MARGIN,
        metrics.WELCOME_MARGIN,
        metrics.SETTINGS_MENU_MARGIN,
      ]) {
        assert.ok(metrics.contentWidth(w, margin) + margin * 2 <= w, `w=${w} margen=${margin}`);
        assert.ok(metrics.contentWidth(w, margin) >= 0);
      }
    }
  });
  it('casillas OTP: 6 casillas + 5 espacios = ancho del bloque, siempre dentro del contenido', () => {
    for (const w of WIDTHS) {
      const block = metrics.otpBlockWidth(w);
      const cell = metrics.otpCellWidth(block);
      assert.ok(Math.abs(cell * 6 + 5.4 * 5 - block) < 1e-9);
      assert.ok(block <= metrics.contentWidth(w));
      assert.ok(cell >= 40, `casilla de ${cell} a ${w} pt`);
    }
    assert.ok(
      Math.abs(metrics.otpCellWidth(metrics.otpBlockWidth(402)) - 49) <= 0.5,
      'a 402 pt ≈ 49 como en el Figma',
    );
  });
  it('segmentado: se estira hasta 252,5 y nunca excede el contenido', () => {
    for (const w of WIDTHS)
      assert.ok(metrics.segmentedWidth(metrics.contentWidth(w)) <= metrics.contentWidth(w));
    assert.equal(metrics.segmentedWidth(metrics.contentWidth(402)), 252.5);
    assert.equal(metrics.segmentedWidth(metrics.contentWidth(360)), 252.5);
  });
  it('tab bar (249) centrada con margen positivo en todos los anchos', () => {
    for (const w of WIDTHS) assert.ok(metrics.centeredLeft(w, 249) >= 55, `w=${w}`);
  });
  it('filas: siempre queda espacio de texto positivo junto al monto', () => {
    for (const w of WIDTHS)
      assert.ok(metrics.rowTextWidth(metrics.contentWidth(w)) > 100, `w=${w}`);
  });
  it('overflow(): 0 cuando el elemento ocupa exactamente el contenido; negativo si se desborda', () => {
    assert.equal(metrics.overflow(402, 330), 0);
    assert.ok(
      metrics.overflow(360, 330) < 0,
      'un ancho fijo de 330 SÍ se desborda a 360 (el problema original)',
    );
    assert.equal(metrics.overflow(390, metrics.contentWidth(390)), 0);
  });
  it('el layout ya no expone anchos fijos del Figma para el contenido', () => {
    const keys = JSON.stringify(layout);
    for (const forbidden of ['"contentWidth"', '"blockWidth"'])
      assert.ok(!keys.includes(forbidden), forbidden);
    assert.ok(
      !('width' in layout.card) &&
        !('width' in layout.primaryButton) &&
        !('width' in layout.search),
    );
  });
});

describe('íconos unificados (Lucide)', () => {
  const root = join(__dirname, '..');
  const lucideSrc = readFileSync(join(root, 'src/design-system/icons/lucide.tsx'), 'utf8');
  const imports = [
    ...lucideSrc.matchAll(/import (\w+) from 'lucide-react-native\/icons\/([\w-]+)';/g),
  ].map((m) => ({ id: m[1] as string, file: m[2] as string }));
  const keys = [...lucideSrc.matchAll(/^  '?([a-z0-9-]+)'?: (\w+),$/gm)].map((m) => ({
    name: m[1] as string,
    id: m[2] as string,
  }));

  it('cada ícono del catálogo apunta a un archivo que existe en lucide-react-native', () => {
    assert.ok(imports.length >= 60, `catálogo de ${imports.length}`);
    for (const { file } of imports) {
      assert.ok(
        existsSync(join(root, `node_modules/lucide-react-native/dist/esm/icons/${file}.mjs`)),
        `no existe lucide-react-native/icons/${file}`,
      );
    }
  });
  it('el mapa tiene una entrada por importación y sin duplicados', () => {
    assert.deepEqual(new Set(keys.map((k) => k.id)), new Set(imports.map((i) => i.id)));
    assert.equal(new Set(keys.map((k) => k.name)).size, keys.length);
  });
  it('todos los reemplazos del mapa viejo → nuevo existen en el catálogo', () => {
    const names = new Set(keys.map((k) => k.name));
    for (const [old, now] of Object.entries(ICON_REPLACEMENTS))
      assert.ok(names.has(now), `${old} → ${now} no está en el catálogo`);
  });
  it('los íconos que piden las pantallas están en el catálogo', () => {
    const needed =
      'book-open circle-help headphones message-square bug info shield-check download trash-2 file-text file-lock-2 lock-keyhole eye eye-off sun moon monitor globe check banknote bell chart-column sparkles utensils bus popcorn film heart house graduation-cap shopping-bag ellipsis badge-check'.split(
        ' ',
      );
    const names = new Set(keys.map((k) => k.name));
    for (const n of needed) assert.ok(names.has(n), `falta ${n}`);
  });
  it('ningún archivo de src importa íconos de assets/icons/** (solo la marca puede)', () => {
    const bad: string[] = [];
    const walkDir = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walkDir(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          const text = readFileSync(p, 'utf8');
          for (const m of text.matchAll(
            /(?:from|require\()\s*['"][^'"]*assets\/(icons\/[^'"]*)['"]/g,
          ))
            bad.push(`${p.replace(root, '')}: ${m[1]}`);
        }
      }
    };
    walkDir(join(root, 'src'));
    assert.deepEqual(bad, []);
  });
  it('los SVG antiguos siguen en disco como respaldo', () => {
    for (const f of [
      'tabs/wallet.svg',
      'ui/plus.svg',
      'settings/person.svg',
      'add/piggy-green.svg',
    ]) {
      assert.ok(existsSync(join(root, 'assets/icons', f)), f);
    }
  });
});

describe('esquemas de autenticación', () => {
  const ok = {
    name: 'Kevin',
    email: 'kevin@correo.com',
    password: 'Clave1234',
    confirmPassword: 'Clave1234',
  };
  const fails = (
    schema: {
      safeParse: (v: unknown) => {
        success: boolean;
        error?: { issues: { message: string; path: PropertyKey[] }[] };
      };
    },
    value: unknown,
  ) => {
    const r = schema.safeParse(value);
    assert.equal(r.success, false);
    return r.error?.issues ?? [];
  };

  it('registro válido y nombre recortado', () => {
    const r = signUpSchema.safeParse({ ...ok, name: '  Ana  ', email: '  ana@correo.com ' });
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal(r.data.name, 'Ana');
      assert.equal(r.data.email, 'ana@correo.com');
    }
  });
  it('nombre: mínimo 2 caracteres (con espacios no cuenta)', () => {
    assert.equal(signUpSchema.safeParse({ ...ok, name: 'A' }).success, false);
    assert.equal(signUpSchema.safeParse({ ...ok, name: '  A ' }).success, false);
    assert.equal(signUpSchema.safeParse({ ...ok, name: '   ' }).success, false);
    assert.equal(signUpSchema.safeParse({ ...ok, name: 'Al' }).success, true);
  });
  it('correo inválido', () => {
    for (const email of ['', 'sin-arroba', 'a@', '@b.com', 'a b@c.com']) {
      assert.equal(signUpSchema.safeParse({ ...ok, email }).success, false, email);
    }
  });
  it('contraseña: ≥ 8 con letra y número; bordes de longitud', () => {
    assert.equal(authPasswordSchema.safeParse('abcdefg1').success, true, '8 exactos');
    assert.equal(authPasswordSchema.safeParse('abcdef1').success, false, '7 caracteres');
    assert.equal(authPasswordSchema.safeParse('12345678').success, false, 'sin letra');
    assert.equal(authPasswordSchema.safeParse('abcdefgh').success, false, 'sin número');
    assert.equal(
      authPasswordSchema.safeParse('ABCDEFG1').success,
      true,
      'solo mayúsculas también sirve',
    );
    assert.equal(authPasswordSchema.safeParse('contraseña1').success, true, 'acentos y ñ');
    assert.equal(
      authPasswordSchema.safeParse('a1      ').success,
      true,
      'los espacios cuentan como caracteres',
    );
    assert.equal(authPasswordSchema.safeParse('').success, false);
  });
  it('mensajes en español bajo el campo correcto', () => {
    const short = fails(signUpSchema, { ...ok, password: 'a1', confirmPassword: 'a1' });
    assert.ok(short.some((i) => i.message === 'Mínimo 8 caracteres' && i.path[0] === 'password'));
    const noNumber = fails(signUpSchema, {
      ...ok,
      password: 'abcdefgh',
      confirmPassword: 'abcdefgh',
    });
    assert.ok(noNumber.some((i) => i.message === 'Incluye al menos un número'));
    const noLetter = fails(signUpSchema, {
      ...ok,
      password: '12345678',
      confirmPassword: '12345678',
    });
    assert.ok(noLetter.some((i) => i.message === 'Incluye al menos una letra'));
  });
  it('confirmación distinta → error en confirmPassword', () => {
    const issues = fails(signUpSchema, { ...ok, confirmPassword: 'otra1234' });
    assert.ok(
      issues.some(
        (i) => i.path[0] === 'confirmPassword' && i.message === 'Las contraseñas no coinciden',
      ),
    );
    assert.equal(signUpSchema.safeParse({ ...ok, confirmPassword: '' }).success, false);
  });
  it('inicio de sesión: correo válido y contraseña no vacía (sin reglas de fuerza)', () => {
    assert.equal(signInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success, true);
    assert.equal(signInSchema.safeParse({ email: 'a@b.co', password: '' }).success, false);
    assert.equal(signInSchema.safeParse({ email: 'mal', password: 'x' }).success, false);
  });
  it('recuperar contraseña: solo correo', () => {
    assert.equal(forgotPasswordSchema.safeParse({ email: 'a@b.co' }).success, true);
    assert.equal(forgotPasswordSchema.safeParse({ email: '' }).success, false);
  });
  it('nueva contraseña: mismas reglas y confirmación', () => {
    assert.equal(
      newPasswordSchema.safeParse({ password: 'Nueva1234', confirmPassword: 'Nueva1234' }).success,
      true,
    );
    assert.equal(
      newPasswordSchema.safeParse({ password: 'Nueva1234', confirmPassword: 'Nueva12345' }).success,
      false,
    );
    assert.equal(
      newPasswordSchema.safeParse({ password: 'corta1', confirmPassword: 'corta1' }).success,
      false,
    );
  });
  it('código: exactamente 6 dígitos', () => {
    assert.equal(verifyCodeSchema.safeParse({ code: '123456' }).success, true);
    for (const code of ['', '12345', '1234567', '12345a', '12 456'])
      assert.equal(verifyCodeSchema.safeParse({ code }).success, false, code);
  });
});

describe('código OTP (parseo)', () => {
  it('deja solo dígitos y corta a 6', () => {
    assert.equal(parseOtpInput('123456'), '123456');
    assert.equal(parseOtpInput('123 456'), '123456');
    assert.equal(parseOtpInput('Tu código es 482915.'), '482915');
    assert.equal(parseOtpInput('1234567890'), '123456');
    assert.equal(parseOtpInput('abc'), '');
    assert.equal(parseOtpInput(''), '');
  });
  it('pegar el código completo en la primera casilla lo reparte; borrar retrocede', () => {
    const pasted = parseOtpInput('987654');
    assert.deepEqual(pasted.split(''), ['9', '8', '7', '6', '5', '4']);
    assert.equal(parseOtpInput(pasted.slice(0, -1)), '98765', 'borrar un carácter');
    assert.equal(parseOtpInput('12', 4), '12');
  });
  it('isOtpComplete', () => {
    assert.equal(isOtpComplete('123456'), true);
    assert.equal(isOtpComplete('12345'), false);
    assert.equal(isOtpComplete('12345a'), false);
    assert.equal(OTP_LENGTH, 6);
  });
});

describe('cuenta regresiva del reenvío', () => {
  it('empieza en 60 y termina en 0 (01:00 → 00:00)', () => {
    const t0 = 1_000_000;
    const end = countdownEnd(t0);
    assert.equal(RESEND_SECONDS, 60);
    assert.equal(remainingSeconds(end, t0), 60);
    assert.equal(formatCountdown(remainingSeconds(end, t0)), '01:00');
    assert.equal(remainingSeconds(end, t0 + 1_000), 59);
    assert.equal(remainingSeconds(end, t0 + 59_000), 1);
    assert.equal(remainingSeconds(end, t0 + 60_000), 0);
    assert.equal(formatCountdown(remainingSeconds(end, t0 + 60_000)), '00:00');
  });
  it('nunca baja de 0 aunque pase el tiempo (segundo plano)', () => {
    const end = countdownEnd(0);
    assert.equal(remainingSeconds(end, 10 * 60_000), 0);
  });
  it('redondea hacia arriba entre ticks (59,2 s restantes → 60)', () => {
    const end = countdownEnd(0);
    assert.equal(remainingSeconds(end, 800), 60);
    assert.equal(remainingSeconds(end, 1_001), 59);
  });
  it('formato mm:ss', () => {
    assert.equal(formatCountdown(5), '00:05');
    assert.equal(formatCountdown(60), '01:00');
    assert.equal(formatCountdown(75), '01:15');
    assert.equal(formatCountdown(-3), '00:00');
  });
  it('un reenvío reinicia la cuenta en 60', () => {
    const t1 = 5_000_000;
    assert.equal(remainingSeconds(countdownEnd(t1), t1), 60);
  });
});

describe('índice de pantallas (herramienta de revisión)', () => {
  const root = join(__dirname, '..');
  it('tiene las 34 pantallas del Figma que siguen vigentes, sin repetir, cada una con su captura', () => {
    assert.equal(ALL_SCREENS.length, 34);
    assert.equal(new Set(ALL_SCREENS.map((x) => x.key)).size, 34);
    for (const { key } of ALL_SCREENS)
      assert.ok(existsSync(join(root, '../design-spec/app-screens', `${key}.png`)), key);
  });
  it('cada ruta del índice corresponde a un archivo real en src/app', () => {
    for (const { key, href } of ROUTED_SCREENS) {
      if (href.startsWith('/_dev/')) continue; // el 404 se prueba abriendo una ruta que no existe
      const base = href === '/' ? 'index' : `${href.slice(1)}${href === '/(tabs)' ? '/index' : ''}`;
      const candidates = [`src/app/${base}.tsx`, `src/app/${base}/index.tsx`];
      assert.ok(
        candidates.some((c) => existsSync(join(root, c))),
        `${key}: ${href}`,
      );
    }
  });
  it('las pantallas marcadas como listas existen en el índice', () => {
    const keys = new Set(ROUTED_SCREENS.map((x) => x.key));
    for (const k of IMPLEMENTED_SCREENS) assert.ok(keys.has(k), k);
    assert.equal(
      SCREEN_GROUPS.reduce((n, g) => n + g.screens.length, 0),
      34,
    );
  });
});

describe('Actividad (etapa 7.2)', () => {
  const now = new Date(2026, 9, 6, 15, 0); // martes 6 de octubre de 2026
  const tx = (
    id: string,
    d: Date,
    type: 'income' | 'expense',
    categoryId: string | null,
    amount = 1000,
  ) => ({
    id,
    type,
    title: id,
    amount,
    accountId: 'a',
    categoryId,
    categoryLabel: 'Compras',
    icon: '🛍️',
    occurredAt: d.toISOString(),
  });

  it('encabezados de fecha en español', () => {
    assert.equal(dayHeading(new Date(2026, 9, 6, 8), now), 'Hoy');
    assert.equal(dayHeading(new Date(2026, 9, 5, 23), now), 'Ayer');
    assert.equal(dayHeading(new Date(2026, 9, 1, 9), now), 'jueves 1 de octubre');
    assert.equal(formatLongDate(new Date(2026, 9, 6), now), 'martes 6 de octubre');
    assert.equal(formatLongDate(new Date(2025, 11, 31), now), 'miércoles 31 de diciembre de 2025');
  });

  it('agrupa por día conservando el orden', () => {
    const groups = groupTransactionsByDay(
      [
        tx('a', new Date(2026, 9, 6, 10), 'expense', null),
        tx('b', new Date(2026, 9, 6, 8), 'income', null),
        tx('c', new Date(2026, 9, 5, 20), 'expense', null),
        tx('d', new Date(2026, 9, 1, 9), 'expense', null),
      ],
      now,
    );
    assert.deepEqual(
      groups.map((g) => g.label),
      ['Hoy', 'Ayer', 'jueves 1 de octubre'],
    );
    assert.deepEqual(
      groups.map((g) => g.items.length),
      [2, 1, 1],
    );
    assert.equal(groups[0]!.key, dayKey(new Date(2026, 9, 6)));
    assert.deepEqual(groupTransactionsByDay([], now), []);
  });

  it('balance del modo Ambos y serie neta', () => {
    assert.equal(computeBalance(5000, 1500), 3500);
    assert.equal(computeBalance(1000, 4000), -3000);
    const inc = ['Lun', 'Mar', 'Mié'].map((label, i) => ({ label, value: [100, 0, 50][i]! }));
    const exp = ['Lun', 'Mar', 'Mié'].map((label, i) => ({ label, value: [30, 20, 80][i]! }));
    const net = netDailySeries(inc, exp);
    assert.deepEqual(
      net.map((p) => p.value),
      [70, -20, -30],
    );
    assert.equal(
      net.reduce((n, p) => n + p.value, 0),
      computeBalance(150, 130),
    );
  });

  it('día seleccionado por defecto = hoy (Lun=0 … Dom=6)', () => {
    assert.equal(defaultSelectedDay(now), 1);
    assert.equal(weekdayPosition(new Date(2026, 9, 4)), 6); // domingo
    assert.equal(weekdayPosition(new Date(2026, 9, 5)), 0); // lunes
  });

  it('filtro por categoría y signo', () => {
    const list = [
      tx('a', now, 'expense', 'c1'),
      tx('b', now, 'income', 'c2'),
      tx('c', now, 'expense', null),
    ];
    assert.equal(filterByCategory(list, null).length, 3);
    assert.deepEqual(
      filterByCategory(list, 'c1').map((t) => t.id),
      ['a'],
    );
    assert.deepEqual(
      filterByCategory(list, NO_CATEGORY).map((t) => t.id),
      ['c'],
    );
    assert.equal(signedAmount(list[0]!), -1000);
    assert.equal(signedAmount(list[1]!), 1000);
    assert.match(transactionSubtitle(list[0]!), /^Compras, \d{1,2}:\d{2}/);
  });

  it('etiquetas de plan', () => {
    assert.deepEqual(PLAN_LABEL, { weekly: 'Semanal', monthly: 'Mensual', yearly: 'Anual' });
  });
});

import {
  AMOUNT_MAX,
  formatAmountInput,
  parseAmountInput,
  sanitizeAmountDigits,
} from '../src/lib/amountInput';
import { createAccountSchema } from '../src/features/accounts/schemas';
import { createCategorySchema } from '../src/features/categories/schemas';
import { createGoalSchema } from '../src/features/goals/schemas';
import { createSubscriptionSchema } from '../src/features/subscriptions/schemas';
import { createTransactionSchema } from '../src/features/transactions/schemas';
import {
  NO_CATEGORY_VALUE,
  categoryIdFromChoice,
  resolveAccountId,
} from '../src/features/transactions/form';

describe('lote 7.3 · entrada de montos', () => {
  it('separador de miles en vivo, solo dígitos y tope', () => {
    assert.equal(formatAmountInput('700000'), '¢700.000');
    assert.equal(formatAmountInput('¢7.000.000'), '¢7.000.000');
    assert.equal(formatAmountInput(''), '');
    assert.equal(formatAmountInput('abc'), '');
    assert.equal(sanitizeAmountDigits('007'), '7');
    assert.equal(sanitizeAmountDigits('1.5'), '15');
    assert.equal(sanitizeAmountDigits('9999999999'), '999999999');
    assert.equal(Number(sanitizeAmountDigits('1000000000')) <= AMOUNT_MAX, true);
  });
  it('parseo', () => {
    assert.equal(parseAmountInput('¢700.000'), 700000);
    assert.equal(parseAmountInput(''), 0);
    assert.equal(parseAmountInput('¢'), 0);
  });
});

describe('lote 7.3 · esquemas de formularios', () => {
  it('cuenta: monto inicial vacío = 0, nombre recortado, tope', () => {
    const ok = createAccountSchema.parse({ name: '  BCR ', icon: '🏛️', initialAmount: '' });
    assert.equal(ok.name, 'BCR');
    assert.equal(ok.initialAmount, 0);
    assert.equal(
      createAccountSchema.safeParse({ name: '', icon: '🏛️', initialAmount: '1' }).success,
      false,
    );
    assert.equal(
      createAccountSchema.safeParse({ name: 'x'.repeat(61), icon: '🏛️', initialAmount: '1' })
        .success,
      false,
    );
    assert.equal(
      createAccountSchema.safeParse({ name: 'A', icon: '', initialAmount: '1' }).success,
      false,
    );
    assert.equal(
      createAccountSchema.safeParse({ name: 'A', icon: '🏛️', initialAmount: '1000000000' }).success,
      false,
    );
    assert.equal(
      createAccountSchema.safeParse({ name: 'A', icon: '🏛️', initialAmount: '999999999' }).success,
      true,
    );
  });
  it('categoría', () => {
    assert.equal(createCategorySchema.safeParse({ name: 'Mascotas', icon: '🐶' }).success, true);
    assert.equal(createCategorySchema.safeParse({ name: ' ', icon: '🐶' }).success, false);
  });
  it('objetivo: meta > 0 e inicial ≤ meta', () => {
    const base = { name: 'Viaje', icon: '✈️' };
    assert.equal(
      createGoalSchema.safeParse({ ...base, targetAmount: '100', initialAmount: '' }).success,
      true,
    );
    assert.equal(
      createGoalSchema.safeParse({ ...base, targetAmount: '100', initialAmount: '100' }).success,
      true,
    );
    assert.equal(
      createGoalSchema.safeParse({ ...base, targetAmount: '100', initialAmount: '101' }).success,
      false,
    );
    assert.equal(
      createGoalSchema.safeParse({ ...base, targetAmount: '0', initialAmount: '0' }).success,
      false,
    );
  });
  it('suscripción', () => {
    const base = { name: 'Netflix', icon: '🎬', cost: '5000', status: 'active', plan: 'monthly' };
    assert.equal(createSubscriptionSchema.safeParse(base).success, true);
    assert.equal(createSubscriptionSchema.safeParse({ ...base, cost: '0' }).success, false);
    assert.equal(createSubscriptionSchema.safeParse({ ...base, plan: 'daily' }).success, false);
  });
  it('ingreso/gasto: descripción opcional, monto > 0, cuenta obligatoria', () => {
    const base = { type: 'expense', amount: '1500', title: '', accountId: 'a1', categoryId: null };
    assert.equal(createTransactionSchema.safeParse(base).success, true);
    assert.equal(createTransactionSchema.safeParse({ ...base, amount: '0' }).success, false);
    assert.equal(createTransactionSchema.safeParse({ ...base, amount: '12.5' }).success, false);
    assert.equal(createTransactionSchema.safeParse({ ...base, accountId: '' }).success, false);
  });
  it('ingreso/gasto: emoji propio opcional y validado', () => {
    const base = { type: 'income', amount: '1500', title: '', accountId: 'a1', categoryId: null };
    assert.equal(createTransactionSchema.safeParse({ ...base, icon: '🎁' }).success, true);
    assert.equal(createTransactionSchema.safeParse({ ...base, icon: 'abc' }).success, false);
    assert.equal(createTransactionSchema.safeParse({ ...base, icon: '' }).success, false);
    assert.equal(
      createTransactionSchema.safeParse(base).success,
      true,
      'sin emoji sigue siendo válido',
    );
  });
  it('cuenta por defecto y categoría elegida', () => {
    const accs = [{ id: 'a' }, { id: 'b' }] as never[];
    assert.equal(resolveAccountId(accs, null), 'a');
    assert.equal(resolveAccountId(accs, 'b'), 'b');
    assert.equal(resolveAccountId(accs, 'zzz'), 'a');
    assert.equal(resolveAccountId([], null), null);
    assert.equal(categoryIdFromChoice(NO_CATEGORY_VALUE), null);
    assert.equal(categoryIdFromChoice(null), null);
    assert.equal(categoryIdFromChoice('c1'), 'c1');
  });
});

describe('lote 7.3 · Consultar', () => {
  const limit = { enabled: true, amount: 100_000, period: 'monthly' as const };
  it('resultado: positivo, cero y negativo', () => {
    assert.equal(computeConsult({ balance: 830000, amount: 700000 }).remaining, 130000);
    assert.equal(computeConsult({ balance: 1000, amount: 1000 }).remaining, 0);
    assert.equal(computeConsult({ balance: 1000, amount: 1500 }).remaining, -500);
  });
  it('aviso de límite por compra: apagado, menor, igual y mayor', () => {
    const notice = (l: typeof limit | null, amount: number) =>
      limitNotice(limitStatus(amount, l), l?.amount ?? 0);
    assert.equal(notice(null, 50_000), null);
    assert.equal(notice({ ...limit, enabled: false }, 500_000), null);
    assert.equal(notice(limit, 99_999), null);
    assert.equal(notice(limit, 100_000), null);
    assert.equal(notice(limit, 130_000)?.detail, '¢30.000 por encima');
  });
});

import {
  changePasswordSchema,
  limitSchema,
  phoneSchema,
  profileSchema,
  usernameSchema,
} from '../src/features/settings/schemas';
import {
  CURRENCIES,
  currencySymbol,
  normalizeCurrency,
  setActiveCurrency,
} from '../src/lib/currency';
import { formatCurrency } from '../src/lib/formatCurrency';
import { formatShortDate } from '../src/lib/dates';

describe('lote 7.4 · ajustes', () => {
  it('perfil: nombre 2–60, usuario 3–30 en minúsculas, teléfono opcional', () => {
    assert.equal(
      profileSchema.safeParse({ fullName: 'Ke', username: 'kev', phone: '' }).success,
      true,
    );
    assert.equal(
      profileSchema.safeParse({ fullName: 'K', username: 'kev', phone: '' }).success,
      false,
    );
    assert.equal(
      profileSchema.safeParse({ fullName: 'x'.repeat(61), username: 'kev', phone: '' }).success,
      false,
    );
    assert.equal(usernameSchema.safeParse('kevin.m_1').success, true);
    assert.equal(usernameSchema.safeParse('Kevin').success, false);
    assert.equal(usernameSchema.safeParse('ab').success, false);
    assert.equal(usernameSchema.safeParse('a'.repeat(31)).success, false);
    assert.equal(usernameSchema.safeParse('con espacio').success, false);
    assert.equal(phoneSchema.safeParse('').success, true);
    assert.equal(phoneSchema.safeParse('+506 8888 8888').success, true);
    assert.equal(phoneSchema.safeParse('123456').success, false);
    assert.equal(phoneSchema.safeParse('1'.repeat(16)).success, false);
    assert.equal(phoneSchema.safeParse('abc1234567').success, false);
  });
  it('contraseña de Ajustes', () => {
    const ok = { currentPassword: 'x', newPassword: 'Abcdefg1', repeatPassword: 'Abcdefg1' };
    assert.equal(changePasswordSchema.safeParse(ok).success, true);
    for (const bad of ['abcdefg1', 'ABCDEFG1', 'Abcdefgh', 'Abc1']) {
      assert.equal(
        changePasswordSchema.safeParse({ ...ok, newPassword: bad, repeatPassword: bad }).success,
        false,
        bad,
      );
    }
    assert.equal(
      changePasswordSchema.safeParse({ ...ok, repeatPassword: 'Otra1234' }).success,
      false,
    );
    assert.equal(changePasswordSchema.safeParse({ ...ok, currentPassword: '' }).success, false);
  });
  it('límite: activo exige monto > 0; inactivo permite 0', () => {
    assert.equal(
      limitSchema.safeParse({ enabled: true, amount: '0', period: 'weekly' }).success,
      false,
    );
    assert.equal(
      limitSchema.safeParse({ enabled: false, amount: '0', period: 'monthly' }).success,
      true,
    );
    assert.equal(
      limitSchema.safeParse({ enabled: true, amount: '300000', period: 'monthly' }).success,
      true,
    );
    assert.equal(
      limitSchema.safeParse({ enabled: true, amount: '5', period: 'daily' }).success,
      false,
    );
  });
  it('moneda por código', () => {
    assert.deepEqual(
      CURRENCIES.map((c) => c.code),
      ['CRC', 'USD'],
    );
    assert.equal(currencySymbol('USD'), '$');
    assert.equal(formatCurrency(1500), '¢1.500');
    setActiveCurrency('USD');
    assert.equal(formatCurrency(1500), '$1.500');
    assert.equal(formatCurrency(-1500, { spaced: true }), '-$ 1.500');
    setActiveCurrency('CRC');
    assert.equal(formatCurrency(1500), '¢1.500');
  });
  it('moneda guardada desconocida (EUR/GBP de versiones previas) se trata como CRC', () => {
    assert.equal(normalizeCurrency('EUR'), 'CRC');
    assert.equal(normalizeCurrency('GBP'), 'CRC');
    assert.equal(normalizeCurrency(undefined), 'CRC');
    assert.equal(normalizeCurrency('USD'), 'USD');
    const s = settingsFromRow({
      user_id: 'u',
      currency: 'EUR',
      language: 'es',
      appearance: 'system',
      limit_enabled: false,
      limit_amount: 0,
      limit_period: 'monthly',
      notify_subscriptions: true,
      notify_goals: true,
      notify_limit: true,
      notify_activity: false,
      notify_news: true,
      notify_email: true,
      updated_at: '',
    });
    assert.equal(s.currency, 'CRC');
  });
  it('"Próxima fecha" en español y hora local', () => {
    assert.equal(formatShortDate(parseLocalDate('2026-10-11')), '11 oct. 2026');
    assert.equal(formatShortDate(parseLocalDate('2026-01-01')), '1 ene. 2026');
  });
});

import { DELETE_ACCOUNT_UNAVAILABLE, isFunctionUnavailable } from '../src/data/supabase/errors';
import { createMockRepositories } from '../src/data/mock';
import { buildDataExport, serializeExport } from '../src/features/settings/exportData';
import { FAQ, HELP_CENTER } from '../src/features/settings/helpContent';
import {
  APPEARANCE_OPTIONS,
  LANGUAGE_OPTIONS,
  NOTIFICATION_ITEMS,
  withNotificationPref,
} from '../src/features/settings/options';
import { SUPPORT_SUBJECT, buildBugReportBody, buildMailto } from '../src/features/settings/support';

describe('lote 7.5 · ajustes de la app', () => {
  it('exportación: forma del JSON, sin tokens ni identificadores internos del perfil', async () => {
    const repos = createMockRepositories();
    const data = await buildDataExport(repos, new Date('2026-10-06T12:00:00Z'));
    assert.equal(data.app, 'Pigxel');
    assert.equal(data.exportedAt, '2026-10-06T12:00:00.000Z');
    for (const k of [
      'profile',
      'settings',
      'accounts',
      'categories',
      'transactions',
      'subscriptions',
      'goals',
    ]) {
      assert.ok(k in data, k);
    }
    assert.deepEqual(Object.keys(data.profile).sort(), ['email', 'fullName', 'phone', 'username']);
    const json = serializeExport(data);
    assert.deepEqual(JSON.parse(json), JSON.parse(JSON.stringify(data)));
    assert.doesNotMatch(json, /token|password|contrase|service_role|apikey/i);
    assert.ok(json.includes('\n  "'), 'legible (con sangría)');
    assert.ok(data.accounts.length > 0);
  });
  it('FAQ y centro de ayuda: 4–6 textos no vacíos y sin repetir', () => {
    for (const list of [FAQ, HELP_CENTER]) {
      assert.ok(list.length >= 4 && list.length <= 6);
      for (const i of list) {
        assert.ok(i.question.trim().length > 5 && i.answer.trim().length > 20);
      }
      assert.equal(new Set(list.map((i) => i.question)).size, list.length);
    }
  });
  it('mailto: codificación y campos', () => {
    const url = buildMailto({
      to: ' ayuda@pigxel.app ',
      subject: 'Reporte de error · Pigxel',
      body: 'Línea 1\nCon & signo = ñ',
    });
    assert.ok(url.startsWith('mailto:ayuda@pigxel.app?subject='));
    assert.ok(url.includes('subject=Reporte%20de%20error%20%C2%B7%20Pigxel'));
    assert.ok(url.includes('body=L%C3%ADnea%201%0ACon%20%26%20signo%20%3D%20%C3%B1'));
    assert.equal(url.includes(' '), false);
    assert.equal(buildMailto({ to: 'a@b.co', subject: 'x' }), 'mailto:a@b.co?subject=x');
    const body = buildBugReportBody({ appVersion: '1.0.0', platform: 'iOS', osVersion: '26.0' });
    assert.match(body, /Versión de Pigxel: 1\.0\.0/);
    assert.match(body, /Plataforma: iOS/);
    assert.match(body, /Versión del sistema: 26\.0/);
    assert.deepEqual(Object.keys(SUPPORT_SUBJECT).sort(), ['bug', 'feedback', 'support']);
  });
  it('preferencias de notificaciones', () => {
    assert.deepEqual(
      NOTIFICATION_ITEMS.map((i) => i.key),
      ['subscriptions', 'goals'],
    );
    const prefs = { subscriptions: true, goals: false, email: true };
    const next = withNotificationPref(prefs, 'goals', true);
    assert.equal(next.goals, true);
    assert.equal(prefs.goals, false);
    assert.deepEqual({ ...next, goals: false }, prefs);
    assert.equal(APPEARANCE_OPTIONS.length, 3);
    assert.deepEqual(
      LANGUAGE_OPTIONS.map((l) => l.value),
      ['es'],
    );
  });
  it('eliminar cuenta: función inexistente se reconoce', () => {
    assert.equal(isFunctionUnavailable({ context: { status: 404 } }), true);
    assert.equal(isFunctionUnavailable({ name: 'FunctionsFetchError' }), true);
    assert.equal(
      isFunctionUnavailable({ name: 'FunctionsHttpError', context: { status: 500 } }),
      false,
    );
    assert.equal(DELETE_ACCOUNT_UNAVAILABLE, 'Esta función aún no está disponible');
  });
  it('mock: deleteAccount cierra sesión sin fallar', async () => {
    await createMockRepositories().settings.deleteAccount();
  });
  it('cierre del frontend: 37 pantallas, todas listas, con archivo y sin stubs', () => {
    const all = ROUTED_SCREENS;
    assert.equal(all.length, 37);
    const root = join(__dirname, '../src/app');
    for (const s of all) {
      assert.ok(IMPLEMENTED_SCREENS.has(s.key), `${s.key} no está marcada como lista`);
      if (s.key === 'error-404') continue; // abre una ruta inexistente a propósito
      const path = s.href === '/' ? 'index' : s.href.slice(1);
      const candidates = [`${path}.tsx`, `${path}/index.tsx`];
      const file = candidates.map((c) => join(root, c)).find(existsSync);
      assert.ok(file, `sin archivo para ${s.href}`);
      assert.doesNotMatch(
        readFileSync(file as string, 'utf8'),
        /ScreenPlaceholder/,
        `${s.href} sigue siendo stub`,
      );
    }
    assert.equal(IMPLEMENTED_SCREENS.size, 37);
  });
});

import { EMOJI_CHOICES, pickRandomEmoji, type EmojiKind } from '../src/lib/randomEmoji';

describe('v1.0.1', () => {
  const kinds = Object.keys(EMOJI_CHOICES) as EmojiKind[];
  it('emoji aleatorio: de la lista del tipo, válido y estable con el mismo seed', () => {
    for (const kind of kinds) {
      assert.ok(EMOJI_CHOICES[kind].length >= 6);
      for (const e of EMOJI_CHOICES[kind]) assert.ok(validateEmoji(e), `${kind} ${e}`);
      for (let seed = 0; seed < 50; seed++) {
        const e = pickRandomEmoji(kind, seed);
        assert.ok(EMOJI_CHOICES[kind].includes(e));
        assert.equal(pickRandomEmoji(kind, seed), e);
      }
      const seen = new Set(Array.from({ length: 200 }, (_, i) => pickRandomEmoji(kind, i)));
      assert.ok(seen.size > 1, 'varía');
    }
  });
  it('emoji aleatorio: evita repetir el último usado', () => {
    for (const kind of kinds) {
      for (const avoid of EMOJI_CHOICES[kind]) {
        for (let seed = 0; seed < 30; seed++)
          assert.notEqual(pickRandomEmoji(kind, seed, avoid), avoid);
      }
    }
  });
  it('el menú Agregar solo crea: abre formularios, sin listas ni enlaces a Ajustes', () => {
    const src = readFileSync(join(__dirname, '../src/app/add/index.tsx'), 'utf8');
    assert.doesNotMatch(src, /\/\(tabs\)\/settings/);
    assert.doesNotMatch(src, /-list/);
    for (const f of ['account', 'category', 'subscription', 'goal'])
      assert.match(src, new RegExp(`/add/${f}'`));
    for (const f of ['accounts-list', 'categories-list', 'subscriptions-list', 'goals-list'])
      assert.ok(!existsSync(join(__dirname, `../src/app/add/${f}.tsx`)), f);
    assert.equal(EXTRA_SCREENS.length, 3);
    assert.ok(existsSync(join(__dirname, '../src/app/(tabs)/settings/accounts.tsx')));
  });
  it('ningún archivo de add/ ni de core/forms navega a Ajustes', () => {
    const dirs = ['../src/app/add', '../src/core/forms'];
    for (const d of dirs) {
      for (const f of readdirSync(join(__dirname, d))) {
        const text = readFileSync(join(__dirname, d, f), 'utf8');
        assert.doesNotMatch(text, /\(tabs\)\/settings/, `${d}/${f}`);
      }
    }
  });
});

import { dropStretch, indicatorLeftAt, nearestTabIndex } from '../src/lib/tabDrag';
import { OTP_CASCADE_MS, errorClearOrder, landingDelays } from '../src/lib/otp';
import { deleteConfirmation } from '../src/features/deletion/messages';

describe('v1.1.0 · movimiento', () => {
  it('barra de pestañas: pestaña más cercana y posición del indicador', () => {
    const STEP = 82;
    const ACTIVE = 85;
    assert.equal(indicatorLeftAt(0, STEP, ACTIVE, 3), 0);
    assert.equal(indicatorLeftAt(300, STEP, ACTIVE, 3), 164);
    assert.equal(indicatorLeftAt(124.5, STEP, ACTIVE, 3), 82);
    assert.equal(nearestTabIndex(0, STEP, 3), 0);
    assert.equal(nearestTabIndex(40, STEP, 3), 0);
    assert.equal(nearestTabIndex(42, STEP, 3), 1);
    assert.equal(nearestTabIndex(120, STEP, 3), 1);
    assert.equal(nearestTabIndex(124, STEP, 3), 2);
    assert.equal(nearestTabIndex(999, STEP, 3), 2);
    assert.equal(nearestTabIndex(-50, STEP, 3), 0);
    assert.equal(dropStretch(0, STEP), 0);
    assert.equal(dropStretch(-41, STEP), 0.5);
    assert.equal(dropStretch(500, STEP), 1);
  });
  it('OTP: cascada de aterrizaje y orden de vaciado por error', () => {
    assert.deepEqual(
      landingDelays(0, 6).map((d) => d.delay),
      [0, 20, 40, 60, 80, 100],
    );
    assert.deepEqual(landingDelays(3, 4), [{ index: 3, delay: 0 }]);
    assert.deepEqual(landingDelays(4, 4), []);
    assert.deepEqual(landingDelays(6, 5), []); // borrar no aterriza nada
    assert.equal(OTP_CASCADE_MS, 20);
    assert.deepEqual(errorClearOrder(6), [5, 4, 3, 2, 1, 0]);
  });
  it('confirmación de borrado: singular/plural, con y sin movimientos', () => {
    assert.equal(deleteConfirmation('account', 'BCR', 1).title, '¿Eliminar «BCR»?');
    assert.match(
      deleteConfirmation('account', 'BCR', 1).message,
      /Se eliminarán también 1 movimiento de esta cuenta/,
    );
    assert.match(
      deleteConfirmation('account', 'BCR', 12).message,
      /también 12 movimientos de esta cuenta/,
    );
    assert.doesNotMatch(deleteConfirmation('account', 'BCR', 0).message, /movimiento/);
    assert.match(deleteConfirmation('account', 'BCR', 0).message, /no se puede deshacer/);
    assert.match(
      deleteConfirmation('category', 'Salud', 1).message,
      /1 movimiento quedará sin categoría/,
    );
    assert.match(
      deleteConfirmation('category', 'Salud', 3).message,
      /3 movimientos quedarán sin categoría/,
    );
    assert.match(deleteConfirmation('category', 'Salud', 3).message, /no se eliminan/);
    assert.equal(
      deleteConfirmation('category', 'Salud', 0).message,
      'Esta acción no se puede deshacer.',
    );
    assert.match(deleteConfirmation('subscription', 'Netflix').message, /costo y su próxima fecha/);
    assert.match(deleteConfirmation('goal', 'Viaje').message, /avance/);
  });
  it('mock: borrar cuenta elimina sus movimientos; borrar categoría los conserva sin categoría', async () => {
    const repos = createMockRepositories();
    const [account] = await repos.accounts.list();
    const before = await repos.transactions.list();
    const n = await repos.accounts.countTransactions(account!.id);
    assert.equal(before.filter((t) => t.accountId === account!.id).length, n);
    const cats = await repos.categories.list();
    const withCat = before.find((t) => t.categoryId);
    if (withCat) {
      const count = await repos.categories.countTransactions(withCat.categoryId!);
      assert.ok(count >= 1);
      await repos.categories.delete(withCat.categoryId!);
      const after = await repos.transactions.list();
      const kept = after.find((t) => t.id === withCat.id);
      assert.ok(kept, 'el movimiento se conserva');
      assert.equal(kept!.categoryId, null);
      assert.equal(kept!.categoryLabel, 'Sin categoría');
      assert.equal((await repos.categories.list()).length, cats.length - 1);
    }
    await repos.accounts.delete(account!.id);
    assert.ok(!(await repos.accounts.list()).some((a) => a.id === account!.id));
    assert.equal(
      (await repos.transactions.list()).filter((t) => t.accountId === account!.id).length,
      0,
    );
    const [sub] = await repos.subscriptions.list();
    await repos.subscriptions.delete(sub!.id);
    assert.ok(!(await repos.subscriptions.list()).some((s) => s.id === sub!.id));
    const [goal] = await repos.goals.list();
    await repos.goals.delete(goal!.id);
    assert.ok(!(await repos.goals.list()).some((g) => g.id === goal!.id));
    await assert.rejects(() => repos.goals.delete('no-existe'), /No encontramos/);
  });
});

// ───────── v1.3.0 · avisos, pagar suscripción y abonar ─────────
import { applyContribution } from '../src/features/goals/contribute';
import { buildInbox, dueText } from '../src/features/notifications/inbox';
import { buildReminders, reminderAt } from '../src/features/notifications/reminders';
import { EMPTY_STATE, parseNotifState, withThreshold } from '../src/features/notifications/state';
import {
  goalPercent,
  newlyCrossed,
  reachedThreshold,
} from '../src/features/notifications/thresholds';
import { firstChargeDate } from '../src/features/subscriptions/firstCharge';
import { nextChargeAfterPayment, toLocalDateString as ymd } from '../src/lib/planPeriod';

describe('v1.3.0 · fechas de cobro', () => {
  const next = (from: string, plan: 'weekly' | 'monthly' | 'yearly', today = '2026-01-01') =>
    ymd(nextChargeAfterPayment(parseLocalDate(from), plan, parseLocalDate(today)));
  it('semanal +7 días, mensual +1 mes, anual +1 año', () => {
    assert.equal(next('2026-10-07', 'weekly', '2026-10-07'), '2026-10-14');
    assert.equal(next('2026-10-07', 'monthly', '2026-10-07'), '2026-11-07');
    assert.equal(next('2026-10-07', 'yearly', '2026-10-07'), '2027-10-07');
  });
  it('31 de enero → 28 de febrero (y 29 en bisiesto)', () => {
    assert.equal(next('2026-01-31', 'monthly'), '2026-02-28');
    assert.equal(next('2028-01-31', 'monthly'), '2028-02-29');
  });
  it('29 de febrero bisiesto + 1 año → 28 de febrero', () => {
    assert.equal(next('2028-02-29', 'yearly', '2028-02-29'), '2029-02-28');
  });
  it('atrasada: sigue avanzando hasta una fecha posterior a hoy', () => {
    assert.equal(next('2026-07-07', 'monthly', '2026-10-07'), '2026-11-07');
    assert.equal(next('2026-09-01', 'weekly', '2026-10-07'), '2026-10-13');
  });
  it('primer cobro elegible: hoy, mañana o según plan', () => {
    const now = new Date(2026, 9, 7, 15, 30);
    assert.equal(firstChargeDate('today', 'monthly', now), '2026-10-07');
    assert.equal(firstChargeDate('tomorrow', 'monthly', now), '2026-10-08');
    assert.equal(firstChargeDate('plan', 'monthly', now), '2026-11-07');
    assert.equal(firstChargeDate('plan', 'weekly', now), '2026-10-14');
    assert.equal(firstChargeDate('tomorrow', 'weekly', new Date(2026, 11, 31)), '2027-01-01');
  });
});

describe('v1.3.0 · abonar a un objetivo', () => {
  it('suma, nunca pasa de la meta ni baja de 0', () => {
    assert.equal(applyContribution(20_000, 100_000, 30_000), 50_000);
    assert.equal(applyContribution(90_000, 100_000, 50_000), 100_000);
    assert.equal(applyContribution(100_000, 100_000, 1), 100_000);
    assert.equal(applyContribution(-5, 100, 10), 10);
  });
  it('rechaza abonos no enteros, cero o negativos', () => {
    for (const bad of [0, -1, 1.5, Number.NaN])
      assert.throws(() => applyContribution(0, 100, bad), /mayor que 0/);
  });
});

describe('v1.3.0 · umbrales de objetivos', () => {
  it('avance entero hacia abajo; 100 solo con la meta completa', () => {
    assert.equal(goalPercent({ currentAmount: 996, targetAmount: 1000 }), 99);
    assert.equal(goalPercent({ currentAmount: 1000, targetAmount: 1000 }), 100);
    assert.equal(goalPercent({ currentAmount: 0, targetAmount: 0 }), 0);
  });
  it('mayor umbral alcanzado', () => {
    assert.equal(reachedThreshold(49), null);
    assert.equal(reachedThreshold(50), 50);
    assert.equal(reachedThreshold(80), 75);
    assert.equal(reachedThreshold(90), 90);
    assert.equal(reachedThreshold(100), 100);
  });
  it('cruzar varios a la vez avisa solo el mayor; nunca repite', () => {
    assert.equal(newlyCrossed(80, undefined, 40), 75);
    assert.equal(newlyCrossed(80, 75, 40), null);
    assert.equal(newlyCrossed(95, 75, 80), 90);
    assert.equal(newlyCrossed(100, 90, 95), 100);
    assert.equal(newlyCrossed(100, 100, 100), null);
  });
  it('lo ya alcanzado antes de abonar no se avisa', () => {
    assert.equal(newlyCrossed(60, undefined, 55), null);
    assert.equal(newlyCrossed(60, undefined, 45), 50);
    assert.equal(newlyCrossed(30, undefined, 10), null);
  });
});

describe('v1.3.0 · bandeja y avisos', () => {
  const today = new Date(2026, 9, 7, 12, 0);
  const sub = (id: string, charge: string, over: object = {}) => ({
    id,
    name: `Sub ${id}`,
    icon: '📺',
    cost: 5000,
    status: 'active' as const,
    plan: 'monthly' as const,
    nextChargeAt: parseLocalDate(charge).toISOString(),
    ...over,
  });
  const goal = (id: string, current: number, target = 100) => ({
    id,
    name: `Meta ${id}`,
    icon: '🎯',
    targetAmount: target,
    currentAmount: current,
    progressPercent: current,
  });
  const prefs = { subscriptions: true, goals: true };

  it('suscripciones: hoy y vencidas sí; futuras e inactivas no', () => {
    const items = buildInbox({
      subscriptions: [
        sub('a', '2026-10-07'),
        sub('b', '2026-10-05'),
        sub('c', '2026-10-08'),
        sub('d', '2026-10-01', { status: 'inactive' }),
      ],
      goals: [],
      prefs,
      seen: {},
      today,
    });
    assert.deepEqual(
      items.map((i) => i.id),
      ['sub-b', 'sub-a'],
    );
    assert.equal(items[0]!.kind === 'subscription' && items[0]!.overdueDays, 2);
    assert.equal(dueText(0), 'Se cobra hoy');
    assert.equal(dueText(1), 'Venció hace 1 día');
    assert.equal(dueText(3), 'Venció hace 3 días');
  });
  it('objetivos: umbral más alto aún no visto; lo visto no reaparece', () => {
    const goals = [goal('x', 80), goal('y', 40), goal('z', 100)];
    const first = buildInbox({ subscriptions: [], goals, prefs, seen: {}, today });
    assert.deepEqual(
      first.map((i) => i.kind === 'goal' && [i.goal.id, i.threshold]),
      [
        ['z', 100],
        ['x', 75],
      ],
    );
    const seen = buildInbox({ subscriptions: [], goals, prefs, seen: { x: 75, z: 100 }, today });
    assert.equal(seen.length, 0);
    const grew = buildInbox({
      subscriptions: [],
      goals: [goal('x', 92)],
      prefs,
      seen: { x: 75 },
      today,
    });
    assert.equal(grew[0]!.kind === 'goal' && grew[0]!.threshold, 90);
  });
  it('interruptores apagados vacían su parte de la bandeja', () => {
    const args = {
      subscriptions: [sub('a', '2026-10-07')],
      goals: [goal('x', 80)],
      seen: {},
      today,
    };
    assert.equal(buildInbox({ ...args, prefs: { subscriptions: false, goals: true } }).length, 1);
    assert.equal(buildInbox({ ...args, prefs: { subscriptions: true, goals: false } }).length, 1);
    assert.equal(buildInbox({ ...args, prefs: { subscriptions: false, goals: false } }).length, 0);
  });
  it('avisos locales: 9:00 del día de cobro, solo activas y a futuro', () => {
    const morning = new Date(2026, 9, 7, 7, 0);
    const at = reminderAt(sub('a', '2026-10-07') as never, morning);
    assert.equal(at?.getHours(), 9);
    assert.equal(at?.getDate(), 7);
    assert.equal(reminderAt(sub('a', '2026-10-07') as never, new Date(2026, 9, 7, 10, 0)), null);
    const list = buildReminders(
      [
        sub('a', '2026-10-09'),
        sub('b', '2026-10-08'),
        sub('c', '2026-10-08', { status: 'inactive' }),
        sub('d', '2026-10-01'),
      ] as never,
      morning,
    );
    assert.deepEqual(
      list.map((r) => r.identifier),
      ['sub-b', 'sub-a'],
    );
    assert.match(list[0]!.title, /Hoy se cobra «Sub b»/);
  });
  it('registro local: lectura segura y umbral que nunca retrocede', () => {
    assert.deepEqual(parseNotifState(null), EMPTY_STATE);
    assert.deepEqual(parseNotifState('{roto'), EMPTY_STATE);
    assert.deepEqual(parseNotifState('{"announced":{"a":50},"seen":{"a":"x"}}'), {
      announced: { a: 50 },
      seen: {},
    });
    assert.equal(withThreshold({ a: 90 }, 'a', 50).a, 90);
    assert.equal(withThreshold({ a: 50 }, 'a', 75).a, 75);
  });
});

// ───────── v1.4.0 · legal y descarga de movimientos ─────────
import { strFromU8, unzipSync } from 'fflate';
import {
  exportFileName,
  inRange,
  periodLabel,
  periodRange as exportRange,
} from '../src/features/export/period';
import {
  MOVEMENT_HEADERS,
  buildMovementsRows,
  buildSummary,
  filterByPeriod,
} from '../src/features/export/rows';
import { buildXlsx } from '../src/features/export/xlsx';
import { PRIVACY_POLICY, TERMS_OF_USE, withContact } from '../src/features/settings/legalContent';

describe('v1.4.0 · periodos de descarga', () => {
  const now = new Date(2026, 9, 6, 15, 30); // 6 oct 2026
  const ymd = (d: Date | null) =>
    d ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : null;

  it('último mes = últimos 30 días contando hoy', () => {
    const r = exportRange('month', now);
    assert.equal(ymd(r.start), '2026-9-7');
    assert.equal(ymd(r.end), '2026-10-7');
  });
  it('último mes cruza fin de año y bisiesto', () => {
    assert.equal(ymd(exportRange('month', new Date(2027, 0, 10)).start), '2026-12-12');
    assert.equal(ymd(exportRange('month', new Date(2028, 2, 1)).start), '2028-2-1');
  });
  it('3 meses con ajuste a fin de mes', () => {
    assert.equal(ymd(exportRange('quarter', now).start), '2026-7-6');
    assert.equal(ymd(exportRange('quarter', new Date(2026, 4, 31)).start), '2026-2-28');
    assert.equal(ymd(exportRange('quarter', new Date(2026, 1, 1)).start), '2025-11-1');
  });
  it('este año = desde el 1 de enero; todo = sin inicio', () => {
    assert.equal(ymd(exportRange('year', now).start), '2026-1-1');
    assert.equal(ymd(exportRange('year', new Date(2027, 0, 1)).start), '2027-1-1');
    assert.equal(exportRange('all', now).start, null);
  });
  it('bordes: incluye hoy entero y excluye mañana y el día anterior al inicio', () => {
    const r = exportRange('month', now);
    assert.equal(inRange(new Date(2026, 9, 6, 23, 59).toISOString(), r), true);
    assert.equal(inRange(new Date(2026, 9, 7, 0, 0).toISOString(), r), false);
    assert.equal(inRange(new Date(2026, 8, 7, 0, 0).toISOString(), r), true);
    assert.equal(inRange(new Date(2026, 8, 6, 23, 59).toISOString(), r), false);
  });
  it('nombre de archivo y etiqueta', () => {
    assert.equal(exportFileName(now), 'Pigxel-movimientos-2026-10-06.xlsx');
    assert.equal(periodLabel('month', now), '7 sep 2026 – 6 oct 2026');
    assert.equal(periodLabel('all', now), 'Todos los movimientos hasta 6 oct 2026');
  });
});

describe('v1.4.0 · Excel de movimientos', () => {
  const now = new Date(2026, 9, 6, 15, 30);
  const accounts = [
    { id: 'a1', name: 'BCR', icon: '🏦', description: null, initialAmount: 0, balance: 0 },
  ];
  const categories = [{ id: 'c1', name: 'Compras & más', icon: '🛒' }];
  const tx = (over: object) => ({
    id: 'secret-id',
    type: 'expense' as const,
    title: 'Café <b>',
    amount: 1500,
    accountId: 'a1',
    categoryId: 'c1',
    categoryLabel: 'Compras',
    icon: '☕',
    occurredAt: new Date(2026, 9, 5, 8, 24).toISOString(),
    ...over,
  });
  const list = [
    tx({}),
    tx({
      id: 'x2',
      type: 'income',
      title: 'Sueldo',
      amount: 20000,
      categoryId: null,
      occurredAt: new Date(2026, 9, 6, 9, 0).toISOString(),
    }),
    tx({ id: 'x3', title: 'Viejo', occurredAt: new Date(2026, 5, 1).toISOString() }),
  ] as never[];

  it('filas: más reciente primero, monto con signo, sin ids', () => {
    const inPeriod = filterByPeriod(list, 'month', now);
    assert.equal(inPeriod.length, 2);
    const rows = buildMovementsRows(inPeriod, accounts as never, categories as never, 'CRC');
    assert.deepEqual(rows[0], [
      '2026-10-06 09:00',
      'Ingreso',
      'Sueldo',
      'Sin categoría',
      'BCR',
      20000,
      'CRC',
    ]);
    assert.deepEqual(rows[1], [
      '2026-10-05 08:24',
      'Gasto',
      'Café <b>',
      'Compras & más',
      'BCR',
      -1500,
      'CRC',
    ]);
    assert.ok(!JSON.stringify(rows).includes('secret-id'));
    assert.equal(MOVEMENT_HEADERS.length, 7);
  });
  it('periodo "Todo" incluye lo antiguo', () => {
    assert.equal(filterByPeriod(list, 'all', now).length, 3);
    assert.equal(filterByPeriod(list, 'year', now).length, 3);
    assert.equal(
      filterByPeriod(list, 'quarter', now).length,
      2,
      'Viejo (1 jun) queda fuera de 3 meses',
    );
  });
  it('resumen: ingresos, gastos y balance', () => {
    const s = buildSummary(filterByPeriod(list, 'month', now), 'month', now);
    assert.equal(s.income, 20000);
    assert.equal(s.expense, 1500);
    assert.equal(s.balance, 18500);
    assert.equal(s.count, 2);
  });
  it('xlsx: firma zip PK, dos hojas, encabezado en negrita, panel congelado, texto escapado', () => {
    const inPeriod = filterByPeriod(list, 'month', now);
    const rows = buildMovementsRows(inPeriod, accounts as never, categories as never, 'CRC');
    const bytes = buildXlsx(rows, buildSummary(inPeriod, 'month', now));
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    const files = unzipSync(bytes);
    assert.deepEqual(Object.keys(files).sort(), [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    const wb = strFromU8(files['xl/workbook.xml']!);
    assert.match(wb, /name="Movimientos"/);
    assert.match(wb, /name="Resumen"/);
    const s1 = strFromU8(files['xl/worksheets/sheet1.xml']!);
    assert.match(s1, /state="frozen"/);
    assert.match(s1, /<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Fecha<\/t>/);
    assert.match(s1, /<c r="F2" s="2"><v>20000<\/v>/);
    assert.match(s1, /<c r="F3" s="2"><v>-1500<\/v>/);
    assert.match(s1, /Café &lt;b&gt;/);
    assert.match(s1, /Compras &amp; más/);
    assert.equal((s1.match(/<row /g) ?? []).length, 3);
    const s2 = strFromU8(files['xl/worksheets/sheet2.xml']!);
    assert.match(s2, /Total de ingresos/);
    assert.match(s2, /<v>18500<\/v>/);
    assert.match(strFromU8(files['xl/styles.xml']!), /<b\/>/);
  });
});

describe('v1.4.0 · textos legales', () => {
  it('documentos con fecha, introducción y secciones no vacías', () => {
    for (const doc of [PRIVACY_POLICY, TERMS_OF_USE]) {
      assert.ok(doc.updated.length > 0 && doc.intro.length > 0);
      assert.ok(doc.sections.length >= 8, doc.title);
      for (const s of doc.sections) {
        assert.ok(s.heading && s.paragraphs.length > 0 && s.paragraphs.every((p) => p.length > 20));
      }
    }
  });
  it('la política menciona lo que de verdad guarda la app y sus derechos', () => {
    const text = JSON.stringify(PRIVACY_POLICY);
    for (const word of [
      'Supabase',
      'RLS',
      'movimientos',
      'Eliminar cuenta',
      'Descargar movimientos',
      'no vende',
    ])
      assert.ok(text.toLowerCase().includes(word.toLowerCase()), word);
  });
  it('el marcador de contacto se sustituye (con y sin correo configurado)', () => {
    const raw = JSON.stringify(TERMS_OF_USE);
    assert.ok(raw.includes('{{contacto}}'));
    assert.equal(
      withContact('Escríbenos a {{contacto}}.', 'ayuda@pigxel.app'),
      'Escríbenos a ayuda@pigxel.app.',
    );
    assert.match(withContact('{{contacto}}', undefined), /correo de soporte/);
  });
  it('las rutas legales existen y están en el índice', () => {
    for (const f of ['privacy-policy', 'terms'])
      assert.ok(existsSync(join(__dirname, `../src/app/(tabs)/settings/${f}.tsx`)), f);
    const privacy = readFileSync(join(__dirname, '../src/app/(tabs)/settings/privacy.tsx'), 'utf8');
    assert.doesNotMatch(privacy, /Documento en preparación/);
    assert.doesNotMatch(privacy, /Descargar datos/);
    assert.match(privacy, /Descargar movimientos/);
  });
});

// ───────── v1.5.0 · tema oscuro ─────────
import { readdirSync as readDir, statSync as statOf } from 'node:fs';
import { contrastRatio } from '../src/design-system/theme/contrast';
import { normalizePreference, resolveScheme } from '../src/design-system/theme/scheme';
import { colorSchemes, darkColors, lightColors } from '../src/design-system/tokens/colors';

describe('v1.5.0 · esquemas de color', () => {
  it('claro y oscuro tienen exactamente las mismas claves', () => {
    assert.deepEqual(Object.keys(darkColors).sort(), Object.keys(lightColors).sort());
    assert.deepEqual(Object.keys(darkColors.brand).sort(), Object.keys(lightColors.brand).sort());
    assert.deepEqual(Object.keys(colorSchemes).sort(), ['dark', 'light']);
  });
  it('el esquema CLARO conserva exactamente los valores de v1.4.0 (instantánea congelada)', () => {
    const frozen = JSON.parse(
      readFileSync(join(__dirname, 'fixtures/colors-v1.4.0.json'), 'utf8'),
    ) as Record<string, unknown>;
    for (const [key, value] of Object.entries(frozen)) {
      assert.deepEqual(
        (lightColors as Record<string, unknown>)[key],
        value,
        `token claro "${key}"`,
      );
    }
  });
  it('los tokens nuevos valen en claro lo que antes estaba escrito a mano', () => {
    const l = lightColors;
    assert.equal(l.ink, '#000000');
    assert.equal(l.field, '#FFFFFF');
    assert.equal(l.sheet, '#F4F4F4');
    assert.equal(l.grabber, '#D9D9D9');
    assert.equal(l.tooltipText, '#FFFFFF');
    assert.equal(l.backdrop, 'rgba(0,0,0,0.3)');
    assert.equal(l.otpError, '#FFE3E3');
    assert.equal(l.searchIcon, '#5E5E5F');
    assert.equal(l.chartGrid, '#E4E4E4');
    assert.equal(l.chartAxis, '#D9D9D9');
  });
  it('contraste mínimo 4,5:1 en los pares texto/fondo clave del oscuro', () => {
    const d = darkColors;
    const pairs: [string, string, string][] = [
      ['texto principal sobre fondo', d.textPrimary, d.bg],
      ['texto principal sobre tarjeta', d.textPrimary, d.card],
      ['texto secundario sobre fondo', d.textSecondary, d.bg],
      ['texto secundario sobre tarjeta', d.textSecondary, d.card],
      ['texto del botón primario', d.buttonPrimaryText, d.buttonPrimary],
      ['gasto (rojo) sobre tarjeta', d.expense, d.card],
      ['ingreso (verde) sobre tarjeta', d.income, d.card],
      ['azul (meta) sobre tarjeta', d.blue, d.card],
      ['nota informativa', d.infoNoteText, d.infoNoteBg],
      ['tooltip', d.tooltipText, d.tooltipBg],
      ['texto sobre campo', d.textPrimary, d.field],
      ['texto sobre hoja', d.textPrimary, d.sheet],
      ['activo del segmentado', d.textPrimary, d.segmentActive],
    ];
    for (const [label, fg, bg] of pairs)
      assert.ok(contrastRatio(fg, bg) >= 4.5, `${label}: ${contrastRatio(fg, bg).toFixed(2)}:1`);
  });
  it('contraste WCAG conocido (negro/blanco = 21)', () => {
    assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 1e-9);
    assert.ok(Math.abs(contrastRatio('#777777', '#FFFFFF') - 4.48) < 0.01);
  });
  it('"Sistema" sigue al sistema; Claro/Oscuro lo ignoran; valores raros = sistema', () => {
    assert.equal(resolveScheme('system', 'dark'), 'dark');
    assert.equal(resolveScheme('system', 'light'), 'light');
    assert.equal(resolveScheme('system', null), 'light');
    assert.equal(resolveScheme('system', 'unspecified'), 'light');
    assert.equal(resolveScheme('light', 'dark'), 'light');
    assert.equal(resolveScheme('dark', 'light'), 'dark');
    assert.equal(normalizePreference('dark'), 'dark');
    assert.equal(normalizePreference('light'), 'light');
    assert.equal(normalizePreference('x'), 'system');
    assert.equal(normalizePreference(undefined), 'system');
  });
});

describe('v1.5.0 · sin colores literales fuera de los tokens', () => {
  /** Excepciones documentadas (docs/tema-oscuro.md): ver motivos allí. */
  const ALLOWED = new Set([
    'src/design-system/tokens/colors.ts', // la única fuente de colores
    'src/design-system/tokens/shadows.ts', // vidrio claro y oscuro (degradados medidos)
    'src/design-system/icons/generated.tsx', // OBSOLETO, ya no se importa
    'src/design-system/icons/iconTokens.ts', // tonos obsoletos del menú Agregar (ya no se importan)
    'src/design-system/emoji/emoji-data.json',
    'src/features/auth/components/SplashLogo.tsx', // tinte blanco del logo monocromo en oscuro
  ]);
  const LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(|['"](white|black)['"]/;
  const walkDir = (dir: string, out: string[] = []): string[] => {
    for (const f of readDir(dir)) {
      const p = join(dir, f);
      if (statOf(p).isDirectory()) walkDir(p, out);
      else if (/\.(ts|tsx)$/.test(f)) out.push(p);
    }
    return out;
  };
  it('ningún archivo de src (salvo excepciones) tiene un color literal en código', () => {
    const root = join(__dirname, '..');
    const offenders: string[] = [];
    for (const file of walkDir(join(root, 'src'))) {
      const rel = file.slice(root.length + 1);
      if (ALLOWED.has(rel)) continue;
      const code = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '') // comentarios de bloque
        .split('\n')
        .map((l) => l.replace(/(^|\s)\/\/.*$/, '')) // comentarios de línea
        .join('\n');
      if (LITERAL.test(code)) offenders.push(rel);
    }
    assert.deepEqual(offenders, []);
  });
  it('ningún componente importa el antiguo `colors` estático', () => {
    const root = join(__dirname, '..');
    for (const file of walkDir(join(root, 'src'))) {
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(
        text,
        /import\s*\{[^}]*\bcolors\b[^}]*\}\s*from/,
        file.slice(root.length + 1),
      );
    }
  });
});

// ───────── v1.7.0 · código OTP por correo ─────────
import {
  CODE_TITLE,
  afterVerify,
  backRoute,
  codeScreenParams,
  codeSubtitle,
  maskEmail,
  parsePurpose,
} from '../src/features/auth/otpFlow';
import { toFriendlyOtpError } from '../src/data/supabase/errors';
import { MOCK_OTP_CODE } from '../src/data/mock/repositories';

describe('v1.7.0 · flujo del código', () => {
  it('enmascara el correo sin revelarlo', () => {
    assert.equal(maskEmail('kevin@gmail.com'), 'k***@gmail.com');
    assert.equal(maskEmail('  a@b.co '), 'a***@b.co');
    assert.equal(maskEmail('@dominio.com'), '***@dominio.com');
    assert.equal(maskEmail('sinarroba'), 's***');
    assert.equal(maskEmail(''), '');
    assert.ok(!maskEmail('kevinmirandaa04@gmail.com').includes('evinmiranda'));
  });
  it('subtítulo con el correo enmascarado (o genérico sin correo)', () => {
    assert.equal(
      codeSubtitle('kevin@gmail.com'),
      'Te enviamos un código de 6 dígitos a k***@gmail.com.',
    );
    assert.equal(codeSubtitle(''), 'Te enviamos un código de 6 dígitos a tu correo.');
    assert.equal(CODE_TITLE, 'Ingresa el código de verificación');
  });
  it('propósito: signup, login y recovery; lo desconocido es recovery', () => {
    assert.equal(parsePurpose('signup'), 'signup');
    assert.equal(parsePurpose('login'), 'login');
    assert.equal(parsePurpose('recovery'), 'recovery');
    assert.equal(parsePurpose(undefined), 'recovery');
    assert.equal(parsePurpose('otro'), 'recovery');
  });
  it('máquina de estados: a dónde vuelve cada propósito y qué pasa al verificar', () => {
    assert.equal(backRoute('signup'), '/(auth)/sign-up');
    assert.equal(backRoute('login'), '/(auth)/sign-in');
    assert.equal(backRoute('recovery'), '/(auth)/forgot-password');
    assert.deepEqual(afterVerify('signup'), { kind: 'session' });
    assert.deepEqual(afterVerify('login'), { kind: 'session' });
    assert.deepEqual(afterVerify('recovery'), { kind: 'route', href: '/(auth)/new-password' });
  });
  it('parámetros de la pantalla del código', () => {
    assert.deepEqual(codeScreenParams('a@b.co', 'login'), {
      pathname: '/(auth)/verify-code',
      params: { email: 'a@b.co', purpose: 'login' },
    });
  });
  it('mapeo de errores del código a mensajes en español', () => {
    const msg = (e: object) => toFriendlyOtpError(e).message;
    assert.match(
      msg({ code: 'otp_expired', message: 'Token has expired or is invalid' }),
      /incorrecto o ya venció \(duran 1 hora\)/,
    );
    assert.match(msg({ message: 'Token has expired or is invalid' }), /venció/);
    assert.match(msg({ code: 'invalid_otp', message: 'x' }), /^Código incorrecto/);
    assert.match(msg({ message: 'OTP is invalid' }), /^Código incorrecto/);
    assert.match(msg({ code: 'over_request_rate_limit' }), /Demasiados intentos/);
    assert.match(msg({ status: 429, message: 'rate' }), /Demasiados intentos/);
    assert.match(msg({ code: 'over_email_send_rate_limit' }), /hace poco/);
    assert.match(
      msg({ message: 'For security purposes, you can only request this after 42 seconds.' }),
      /hace poco/,
    );
    assert.match(
      msg({ name: 'AuthRetryableFetchError', message: 'Network request failed' }),
      /Sin conexión/,
    );
    assert.match(msg({}), /Algo salió mal/);
  });
  it('mock: el código de desarrollo es 123456', async () => {
    assert.equal(MOCK_OTP_CODE, '123456');
    const { auth } = createMockRepositories();
    assert.deepEqual(await auth.signUp({ name: 'A', email: 'a@b.co', password: 'x' }), {
      needsCode: true,
    });
    assert.equal(await auth.requestLoginCode({ email: 'a@b.co', password: 'x' }), 'login');
    assert.equal(await auth.getSession(), null, 'sin código no hay sesión');
    await assert.rejects(
      auth.verifyCode({ email: 'a@b.co', code: '000000', purpose: 'login' }),
      /incorrecto/,
    );
    assert.equal(await auth.getSession(), null);
    const session = await auth.verifyCode({ email: 'a@b.co', code: '123456', purpose: 'login' });
    assert.equal(session.email, 'a@b.co');
    assert.notEqual(await auth.getSession(), null);
    await assert.rejects(auth.verifyResetCode({ email: 'a@b.co', code: '111111' }), /incorrecto/);
    await auth.verifyResetCode({ email: 'a@b.co', code: '123456' });
  });
});

describe('v1.7.0 · errores de correo', () => {
  it('un fallo al enviar el correo no se presenta como falta de internet', () => {
    const sendFailure = {
      name: 'AuthRetryableFetchError',
      status: 500,
      message: 'Error sending magic link email',
    };
    assert.match(toFriendlyError(sendFailure).message, /No pudimos enviar el correo/);
    assert.match(
      toFriendlyError({ ...sendFailure, message: 'Error sending recovery email' }).message,
      /No pudimos enviar el correo/,
    );
    assert.match(
      toFriendlyError({ name: 'AuthRetryableFetchError', message: 'Network request failed' })
        .message,
      /Sin conexión/,
    );
  });
});

describe('v1.8.0 · estado del respaldo', () => {
  const base = { status: 'idle' as const, pending: 0, dead: 0, lastSyncAt: null };
  const now = new Date('2026-10-08T12:00:00Z');
  it('textos del estado de sincronización', () => {
    assert.equal(syncSubtitle({ ...base, status: 'syncing' }, now), 'Sincronizando…');
    assert.match(syncSubtitle({ ...base, status: 'no-backup' }, now), /pendiente de activar/);
    assert.match(syncSubtitle({ ...base, status: 'error' }, now), /Toca para reintentar/);
    assert.equal(
      syncSubtitle({ ...base, status: 'offline', pending: 1 }, now),
      'Sin conexión · 1 cambio pendiente',
    );
    assert.equal(
      syncSubtitle({ ...base, status: 'offline', pending: 3 }, now),
      'Sin conexión · 3 cambios pendientes',
    );
    assert.match(syncSubtitle({ ...base, status: 'offline' }, now), /están en este teléfono/);
    assert.equal(syncSubtitle({ ...base, pending: 2 }, now), '2 cambios pendientes');
    assert.equal(syncSubtitle({ ...base, dead: 1 }, now), '1 cambio no se pudo respaldar');
    assert.equal(
      syncSubtitle({ ...base, lastSyncAt: '2026-10-08T11:58:00Z' }, now),
      'Sincronizado hace 2 min',
    );
    assert.equal(syncSubtitle(base, now), 'Todo listo');
  });
  it('tiempo relativo', () => {
    assert.equal(relativeTime('2026-10-08T11:59:50Z', now), 'hace un momento');
    assert.equal(relativeTime('2026-10-08T09:00:00Z', now), 'hace 3 h');
    assert.equal(relativeTime('2026-10-06T12:00:00Z', now), 'hace 2 d');
  });
  it('aviso al cerrar sesión con cambios sin respaldar', () => {
    assert.equal(pendingSignOutWarning(0), null);
    assert.match(pendingSignOutWarning(1) ?? '', /1 cambio sin respaldar/);
    assert.match(pendingSignOutWarning(4) ?? '', /4 cambios sin respaldar/);
  });
});
