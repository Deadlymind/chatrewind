// The figures as tables for a spreadsheet. Commas, UTF-8 with a mark that Excel understands.
import { DAY } from "./clock";
import type { Findings } from "./findings";

/** A cell that starts like a formula is calculated by spreadsheets: a sign in front keeps it a text. */
export function cell(value: string | number): string {
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(1);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
const table = (rows: (string | number)[][]): string => `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;

/** One row for each person. `names` gives the name that may be written down. */
export const peopleTable = (figures: Findings, names: (id: number) => string, heads: string[]): string =>
  table([heads, ...figures.people.map((one) => [names(one.id), one.messages, one.words, one.starts, one.firsts, one.reply < 0 ? "" : Math.round(one.reply), one.nights, one.emoji, one.media, one.links])]);

/** One row for each day, silent ones too. */
export const daysTable = (figures: Findings, heads: string[]): string => table([heads, ...figures.perDay.map((count, index) => [new Date((figures.first + index) * DAY).toISOString().slice(0, 10), count])]);
