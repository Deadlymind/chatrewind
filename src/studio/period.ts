// Which stretch of a chat is on the tape, and which two are compared.
import { DAY, startOfYear } from "@/engine/clock";
import { cutAt, type Days, halvesOf, type Sides } from "@/engine/findings";
import type { Contents } from "@/engine/protocol";

/** Everything, the last twelve months, or one calendar year. */
export type Period = "all" | "last" | number;
export type Compare = { kind: "halves" } | { kind: "cut"; day: number } | { kind: "years"; first: number; second: number };

const yearDays = (year: number): Days => ({ first: startOfYear(year) / DAY, last: startOfYear(year + 1) / DAY - 1 });
const within = (days: Days, all: Days): Days => ({ first: Math.min(all.last, Math.max(days.first, all.first)), last: Math.max(all.first, Math.min(days.last, all.last)) });

export function daysOfPeriod(period: Period, all: Days): Days {
  if (period === "all") return { first: all.first, last: all.last };
  return within(period === "last" ? { first: all.last - 364, last: all.last } : yearDays(period), all);
}

/** A chat of many years begins with its last twelve months: a year is what a tape holds best. */
export const firstPeriod = (all: Days): Period => (all.last - all.first > 430 ? "last" : "all");

export function sidesOf(compare: Compare, days: Days, all: Days): Sides | undefined {
  if (days.last <= days.first) return undefined;
  if (compare.kind === "years") return [within(yearDays(compare.first), all), within(yearDays(compare.second), all)];
  if (compare.kind === "cut" && compare.day > days.first && compare.day <= days.last) return cutAt(days, compare.day);
  return halvesOf(days);
}

/** The two last years that have messages, to begin a comparison with. */
export const lastYears = (contents: Pick<Contents, "years">): { first: number; second: number } | undefined => {
  const years = contents.years.map(([year]) => year);
  return years.length > 1 ? { first: years[years.length - 2], second: years[years.length - 1] } : undefined;
};
