// Times are wall-clock times kept as UTC, so all arithmetic is plain division.
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** Days since 1 January 1970. */
export const dayOf = (at: number): number => Math.floor(at / DAY);
/** Monday is 0. The first of January 1970 was a Thursday. */
export const weekdayOf = (day: number): number => (day + 3) % 7;
export const yearOf = (at: number): number => new Date(at).getUTCFullYear();
export const startOfYear = (year: number): number => Date.UTC(year, 0, 1);

/** The first day of every month that begins in or before the stretch, as days since 1970. */
export function monthsBetween(first: number, last: number): { day: number; month: number; year: number }[] {
  const start = new Date(first * DAY);
  const found: { day: number; month: number; year: number }[] = [];
  for (let year = start.getUTCFullYear(), month = start.getUTCMonth(); ; month += 1) {
    if (month > 11) {
      month = 0;
      year += 1;
    }
    const day = Date.UTC(year, month, 1) / DAY;
    if (day > last) return found;
    found.push({ day, month, year });
  }
}
