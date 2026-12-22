// What the page can ask the worker. The worker keeps the chat; the page only gets figures and
// the few messages it shows.
import type { Choice } from "./telegram";
import type { Days, Findings, Part } from "./findings";
import type { Found, Hit } from "./search";
import type { Columns, ColumnRole, DayOrder, Order, Source } from "./types";

export type Contents = Days & {
  title: string;
  source: Source;
  total: number;
  people: string[];
  notices: number;
  skipped: number;
  order?: DayOrder;
  sure: boolean;
  columns?: Columns;
  /** Messages in every calendar year. */
  years: [year: number, count: number][];
};

export type Asks = {
  open: { ask: { files: File[]; order: Order; columns?: ColumnRole[]; pick?: number }; answer: Contents | { choices: Choice[] } };
  /** `parts` is a stretch, not necessarily the same one, and the day at which it is cut in two. */
  measure: { ask: { days: Days; parts?: { days: Days; cut: number } }; answer: Findings & { parts?: [Part, Part] } };
  divide: { ask: { days: Days; cut: number }; answer: [Part, Part] };
  search: { ask: { query: string; days: Days; who?: number }; answer: Found };
  around: { ask: { index: number }; answer: Hit[] };
};
export type Name = keyof Asks;
export type Ask = { [K in Name]: { id: number; name: K; ask: Asks[K]["ask"] } }[Name];
export type Answer = { id: number; done: unknown } | { id: number; failed: { text: string; values?: Record<string, string | number> } } | { id: number; progress: number };
