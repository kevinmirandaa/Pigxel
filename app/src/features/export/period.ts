/** Periodos de descarga de movimientos (sin React Native). */
export type ExportPeriod = 'month' | 'quarter' | 'year' | 'all';

export const EXPORT_PERIODS: readonly { value: ExportPeriod; label: string; detail: string }[] = [
  { value: 'month', label: 'Último mes', detail: 'Los últimos 30 días' },
  { value: 'quarter', label: 'Últimos 3 meses', detail: 'Los últimos 3 meses' },
  { value: 'year', label: 'Este año', detail: 'Desde el 1 de enero' },
  { value: 'all', label: 'Todo', detail: 'Todos tus movimientos' },
];

export interface PeriodRange {
  /** Inicio inclusivo (hora local, 00:00). `null` = sin límite. */
  start: Date | null;
  /** Fin exclusivo: mañana a las 00:00 (incluye todo el día de hoy). */
  end: Date;
}

/**
 * Rango de fechas del periodo hasta hoy (hora local).
 *  · Último mes = los últimos 30 días contados hasta hoy (hoy incluido): hoy − 29 días.
 *  · Últimos 3 meses = desde el mismo día de hace 3 meses (con ajuste a fin de mes).
 *  · Este año = desde el 1 de enero.
 */
export function periodRange(period: ExportPeriod, now: Date = new Date()): PeriodRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  switch (period) {
    case 'month':
      return { start: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29), end };
    case 'quarter': {
      const first = new Date(today.getFullYear(), today.getMonth() - 3, 1);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      return {
        start: new Date(first.getFullYear(), first.getMonth(), Math.min(today.getDate(), last)),
        end,
      };
    }
    case 'year':
      return { start: new Date(today.getFullYear(), 0, 1), end };
    case 'all':
      return { start: null, end };
  }
}

export function inRange(iso: string, range: PeriodRange): boolean {
  const t = new Date(iso).getTime();
  return (range.start === null || t >= range.start.getTime()) && t < range.end.getTime();
}

const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localDateTime = (d: Date): string =>
  `${localDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const exportFileName = (now: Date = new Date()): string =>
  `Pigxel-movimientos-${localDay(now)}.xlsx`;

/** "7 sep 2026 – 6 oct 2026" / "Todos los movimientos hasta 6 oct 2026". */
export function periodLabel(period: ExportPeriod, now: Date = new Date()): string {
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const f = (d: Date) => `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  const { start } = periodRange(period, now);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return start === null ? `Todos los movimientos hasta ${f(today)}` : `${f(start)} – ${f(today)}`;
}
