/** ISO date helpers. All arithmetic happens in UTC so results never depend on the device timezone. */

const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  return !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function toUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * MS_PER_DAY);
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / MS_PER_DAY);
}

/** Monday of the ISO week that contains `date`. */
export function isoWeekStart(date: string): string {
  const ms = toUtcMs(date);
  const day = new Date(ms).getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  return fromUtcMs(ms + offset * MS_PER_DAY);
}

/** Sunday of the ISO week that contains `date`. */
export function weekEnd(date: string): string {
  return addDays(isoWeekStart(date), 6);
}

/** Whole weeks between the ISO weeks that contain the two dates. */
export function weeksBetween(a: string, b: string): number {
  return Math.floor(diffDays(isoWeekStart(a), isoWeekStart(b)) / 7);
}

export function compareIso(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
