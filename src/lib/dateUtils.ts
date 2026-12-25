export const IST_TIMEZONE = 'Asia/Kolkata';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface IstDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  isoDate: string; // YYYY-MM-DD
}

/**
 * Returns the current calendar date parts strictly evaluated in Asia/Kolkata (IST).
 */
export function getCurrentIstDateParts(now: Date = new Date()): IstDateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(now);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? now.getDate());
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, isoDate };
}

export function getMonthName(month: number): string {
  return MONTH_NAMES[Math.max(0, Math.min(11, month - 1))] ?? 'January';
}

export function getShortMonthName(month: number): string {
  return SHORT_MONTH_NAMES[Math.max(0, Math.min(11, month - 1))] ?? 'Jan';
}

export function formatRentPeriod(month: number, year: number): string {
  return `${getMonthName(month)} ${year}`;
}

export function formatShortRentPeriod(month: number, year: number): string {
  return `${getShortMonthName(month)} ${year}`;
}

/**
 * Formats a YYYY-MM-DD date string into Indian display format, e.g. "05 Dec 2026".
 */
export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (match) {
    const [, year, month, day] = match;
    return `${day} ${getShortMonthName(Number(month))} ${year}`;
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Formats an ISO timestamp into Indian date + time (IST).
 */
export function formatIstDateTime(isoTimestamp: string): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export type CollectionWindowPhase = 'open' | 'overdue' | 'past' | 'future';

export interface CollectionWindowState {
  phase: CollectionWindowPhase;
  currentIst: IstDateParts;
  startDay: number;
  endDay: number;
  label: string;
  description: string;
}

/**
 * Evaluates the rent collection window (days 1–5) for the selected month & year
 * relative to the current date in Asia/Kolkata.
 */
export function getCollectionWindowState(
  selectedMonth: number,
  selectedYear: number,
  startDay = 1,
  endDay = 5,
  now: Date = new Date()
): CollectionWindowState {
  const currentIst = getCurrentIstDateParts(now);
  const selectedKey = selectedYear * 12 + selectedMonth;
  const currentKey = currentIst.year * 12 + currentIst.month;

  if (selectedKey < currentKey) {
    return {
      phase: 'past',
      currentIst,
      startDay,
      endDay,
      label: 'Past Collection Period',
      description: `Historical records for ${formatRentPeriod(selectedMonth, selectedYear)}. Unpaid entries remain Pending.`,
    };
  }

  if (selectedKey > currentKey) {
    return {
      phase: 'future',
      currentIst,
      startDay,
      endDay,
      label: 'Upcoming Period',
      description: `Rent collection window opens on ${startDay} ${getShortMonthName(selectedMonth)} ${selectedYear} (days ${startDay}–${endDay}).`,
    };
  }

  if (currentIst.day >= startDay && currentIst.day <= endDay) {
    const remaining = endDay - currentIst.day;
    return {
      phase: 'open',
      currentIst,
      startDay,
      endDay,
      label: `Collection Window Open · Day ${currentIst.day} of ${endDay}`,
      description:
        remaining === 0
          ? `Final day of the ${startDay}–${endDay} rent collection window for ${formatRentPeriod(selectedMonth, selectedYear)}.`
          : `${remaining} ${remaining === 1 ? 'day' : 'days'} left in the ${startDay}–${endDay} monthly collection window.`,
    };
  }

  return {
    phase: 'overdue',
    currentIst,
    startDay,
    endDay,
    label: `Past Due · After ${endDay}th`,
    description: `Collection window (${startDay}–${endDay} ${getShortMonthName(selectedMonth)}) has closed. Unpaid flats are marked Pending and late payments can still be recorded with their actual payment date.`,
  };
}

/**
 * Returns true if the actual payment date occurred after the 5th of the rent period.
 */
export function isPaymentAfterCollectionWindow(
  paymentDate: string,
  rentMonth: number,
  rentYear: number,
  endDay = 5
): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(paymentDate.trim());
  if (!match) return false;
  const pYear = Number(match[1]);
  const pMonth = Number(match[2]);
  const pDay = Number(match[3]);
  const periodEndKey = rentYear * 10000 + rentMonth * 100 + endDay;
  const payKey = pYear * 10000 + pMonth * 100 + pDay;
  return payKey > periodEndKey;
}

export function buildPaymentLockId(tenantId: string, rentYear: number, rentMonth: number): string {
  return `${tenantId}_${rentYear}_${String(rentMonth).padStart(2, '0')}`;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getSelectableYears(currentYear: number): number[] {
  const years = new Set<number>();
  for (let y = currentYear + 1; y >= currentYear - 4; y--) {
    years.add(y);
  }
  return Array.from(years).sort((a, b) => b - a);
}
