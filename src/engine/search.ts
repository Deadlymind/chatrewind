// Finds messages. Accents and capitals do not matter; all words have to be in the message,
// and what stands in quotation marks has to stand there exactly so.
import { dayOf } from "./clock";
import { type Days, placeOf } from "./findings";
import { type Named, nameFinder } from "./names";
import type { Chat, Kind } from "./types";
import { fold } from "./words";

/** `names` are the places in the text where somebody of this chat is named: they can be covered. */
export type Hit = { index: number; at: number; who: number; text: string; kind: Kind; marks: [from: number, to: number][]; names: Named[] };
export type Found = { total: number; hits: Hit[]; days: [day: number, count: number][]; people: [id: number, count: number][] };

const finders = new WeakMap<Chat, (text: string) => Named[]>();
/** Finds the people of this chat in a text. */
function finderOf(chat: Chat): (text: string) => Named[] {
  const finder = finders.get(chat) ?? nameFinder(chat.people.map((name, id) => ({ id, name })));
  finders.set(chat, finder);
  return finder;
}

function termsOf(query: string): string[] {
  const terms: string[] = [];
  for (const [, exact, word] of query.matchAll(/["“”„]([^"“”„]+)["“”„]|(\S+)/g)) {
    const term = fold(exact ?? word).trim();
    if (term) terms.push(term);
  }
  return terms;
}

/** Where the terms stand in the text as it was written, although they were compared without accents. */
export function marksOf(text: string, terms: readonly string[]): [number, number][] {
  let folded = "";
  const from: number[] = [];
  let at = 0;
  for (const letter of text) {
    const plain = fold(letter);
    for (let unit = 0; unit < plain.length; unit += 1) from.push(at);
    folded += plain;
    at += letter.length;
  }
  from.push(at);
  const marks: [number, number][] = [];
  for (const term of terms) for (let found = folded.indexOf(term); found >= 0; found = folded.indexOf(term, found + term.length)) marks.push([from[found], from[found + term.length]]);
  marks.sort((a, b) => a[0] - b[0]);
  return marks.reduce<[number, number][]>((joined, [start, end]) => {
    const last = joined[joined.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else joined.push([start, end]);
    return joined;
  }, []);
}

export function search(chat: Chat, query: string, days: Days, who?: number, most = 200): Found {
  const terms = termsOf(query);
  const found: Found = { total: 0, hits: [], days: [], people: [] };
  if (!terms.length) return found;
  const perDay = new Map<number, number>();
  const perPerson = new Map<number, number>();
  const end = placeOf(chat.messages, days.last + 1);
  for (let index = placeOf(chat.messages, days.first); index < end; index += 1) {
    const message = chat.messages[index];
    if (!message.text) continue;
    const text = fold(message.text);
    if (!terms.every((term) => text.includes(term))) continue;
    perPerson.set(message.who, (perPerson.get(message.who) ?? 0) + 1);
    if (who !== undefined && message.who !== who) continue;
    found.total += 1;
    const day = dayOf(message.at);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (found.hits.length < most) found.hits.push({ ...message, index, marks: marksOf(message.text, terms), names: finderOf(chat)(message.text) });
  }
  found.days = [...perDay];
  found.people = [...perPerson].sort((a, b) => b[1] - a[1]);
  return found;
}

/** So many messages from one on. */
export function read(chat: Chat, from: number, count: number): Hit[] {
  const start = Math.max(0, from);
  return chat.messages.slice(start, start + count).map((message, offset) => ({ ...message, index: start + offset, marks: [], names: finderOf(chat)(message.text) }));
}

/** The first message at or after a moment. */
export function placeAt(chat: Chat, at: number): number {
  let low = 0;
  let high = chat.messages.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (chat.messages[middle].at < at) low = middle + 1;
    else high = middle;
  }
  return low;
}
