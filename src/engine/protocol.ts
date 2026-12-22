// What the page can ask the worker. The worker keeps the chat; the page only gets figures and
// the few messages it shows.
import type { Choice } from "./telegram";
import type { Days, Findings, Part, Sides } from "./findings";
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
  /** `sides` are two stretches to compare, which may lie outside of `days`. */
  measure: { ask: { days: Days; sides?: Sides }; answer: Findings & { parts?: [Part, Part] } };
  compare: { ask: { sides: Sides }; answer: [Part, Part] };
  search: { ask: { query: string; days: Days; who?: number }; answer: Found };
  read: { ask: { from: number; count: number }; answer: Hit[] };
  placeAt: { ask: { at: number }; answer: number };
};
export type Name = keyof Asks;
export type Ask = { [K in Name]: { id: number; name: K; ask: Asks[K]["ask"] } }[Name];
export type Answer = { id: number; done: unknown } | { id: number; failed: { text: string; columns?: Columns } } | { id: number; progress: number };
