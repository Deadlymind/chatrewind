// Numbers, dates and lengths of time in the visitor's language. English is spelled out here,
// because the build and the browser may know different versions of its rules.
import { DAY } from "@/engine/clock";
import { locale, plural, rtl, t } from "@/i18n";

const longMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const formats = new Map<string, Intl.DateTimeFormat>();
function through(options: Intl.DateTimeFormatOptions, day: number): string {
  const key = `${locale()} ${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale(), { ...options, timeZone: "UTC", numberingSystem: "latn" });
    formats.set(key, format);
  }
  return format.format(day * DAY);
}
const inEnglish = (): boolean => locale() === "en";
const partsOf = (day: number) => {
  const when = new Date(day * DAY);
  return { date: when.getUTCDate(), month: when.getUTCMonth(), year: when.getUTCFullYear() };
};

// 0 to 9 in every language: the figures are set in a typeface that draws no others.
export const number = (value: number, digits = 0): string => value.toLocaleString(inEnglish() ? "en-GB" : locale(), { maximumFractionDigits: digits, minimumFractionDigits: 0, numberingSystem: "latn" });
export const percent = (part: number, whole: number): string => {
  const share = whole ? part / whole : 0;
  const digits = share > 0 && share < 0.1 ? 1 : 0;
  return inEnglish() ? `${number(share * 100, digits)}%` : share.toLocaleString(locale(), { style: "percent", maximumFractionDigits: digits, numberingSystem: "latn" });
};

/** 13 September, and the year when it is asked for. */
export function date(day: number, year = false): string {
  if (!inEnglish()) return through({ day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }, day);
  const parts = partsOf(day);
  return `${parts.date} ${longMonths[parts.month]}${year ? ` ${parts.year}` : ""}`;
}
export function shortDate(day: number, year = false): string {
  if (!inEnglish()) return through({ day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }, day);
  const parts = partsOf(day);
  return `${parts.date} ${longMonths[parts.month].slice(0, 3)}${year ? ` ${parts.year}` : ""}`;
}
export const month = (day: number, length: "long" | "short" = "long"): string => (inEnglish() ? longMonths[partsOf(day).month].slice(0, length === "long" ? undefined : 3) : through({ month: length }, day));
export const yearOf = (day: number): string => String(partsOf(day).year);

/** From one day to another. A whole calendar year is called by its number. */
export function stretch({ first, last }: { first: number; last: number }, years: boolean): string {
  if (first === last) return date(first, years);
  const [from, to] = [partsOf(first), partsOf(last)];
  if (years && from.year === to.year && from.date === 1 && from.month === 0 && to.date === 31 && to.month === 11) return String(from.year);
  return t("{first} to {last}", { first: date(first, years), last: date(last, years) });
}

/** The same in few letters: 6 Jan to 5 Apr 2025. */
export function shortStretch({ first, last }: { first: number; last: number }): string {
  const whole = stretch({ first, last }, true);
  if (whole === yearOf(first)) return whole;
  if (first === last) return shortDate(first, true);
  if (inEnglish()) return t("{first} to {last}", { first: shortDate(first, yearOf(first) !== yearOf(last)), last: shortDate(last, true) });
  const format = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", numberingSystem: "latn" });
  return format.formatRange(first * DAY, last * DAY);
}

/** A month, a quarter or a year, as a heading. */
export function span({ first, unit }: { first: number; unit: "month" | "quarter" | "year" }): string {
  if (unit === "year") return yearOf(first);
  if (unit === "quarter") return `${month(first, "short")} ${yearOf(first)}`;
  return month(first);
}

/** Monday is 0. */
export const weekday = (index: number, length: "long" | "short" = "long"): string => (inEnglish() ? longDays[index].slice(0, length === "long" ? undefined : 3) : through({ weekday: length }, 4 + index));
/** The hour as a clock shows it: 20:00. */
export const hour = (value: number): string => `${String(value).padStart(2, "0")}:00`;
export const clock = (at: number): string => new Date(at).toISOString().slice(11, 16);

/** A change with its sign, which stays in front of the number where writing runs from the right. */
export function change(part: number): string {
  const size = percent(Math.abs(part), 1);
  const none = size === percent(0, 1);
  return `${rtl() ? "\u200e" : ""}${none ? "" : part < 0 ? "−" : "+"}${size}`;
}

/** What can be read on the posters of what should perhaps stay private. */
export function readable({ names, words }: { names: number; words: number }): string {
  const first = plural(names, "{number} name", "{number} names", { number: number(names) });
  const second = plural(words, "{number} word", "{number} words", { number: number(words) });
  if (!names && !words) return t("No name and no word can be read");
  return t("Can be read: {what}", { what: names && words ? t("{first} and {second}", { first, second }) : names ? first : second });
}

/** A length of time in its largest fitting unit. */
export function length(seconds: number): string {
  if (seconds < 60) return plural(Math.round(seconds), "{count} second", "{count} seconds");
  if (seconds < 3570) return plural(Math.round(seconds / 60), "{count} minute", "{count} minutes");
  if (seconds < 172_800) return plural(Math.round(seconds / 3600), "{count} hour", "{count} hours");
  return plural(Math.floor(seconds / 86_400), "{count} day", "{count} days");
}
export function shortLength(seconds: number): string {
  if (seconds < 60) return t("{count} s", { count: Math.round(seconds) });
  if (seconds < 3570) return t("{count} min", { count: Math.round(seconds / 60) });
  return t("{count} h", { count: number(seconds / 3600, seconds < 36_000 ? 1 : 0) });
}
