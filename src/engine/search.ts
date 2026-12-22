// Finds messages. Accents and capitals do not matter; all words have to be in the message,
// and what stands in quotation marks has to stand there exactly so.
import { dayOf } from "./clock";
import { type Days, placeOf } from "./findings";
import type { Chat, Kind } from "./types";
import { fold } from "./words";

export type Hit = { index: number; at: number; who: number; text: string; kind: Kind; marks: [from: number, to: number][] };
export type Found = { total: number; hits: Hit[]; days: [day: number, count: number][]; people: [id: number, count: number][] };

export function termsOf(query: string): string[] {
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
    if (found.hits.length < most) found.hits.push({ ...message, index, marks: marksOf(message.text, terms) });
  }
  found.days = [...perDay];
  found.people = [...perPerson].sort((a, b) => b[1] - a[1]);
  return found;
}

/** The messages before and after one of them. */
export const around = (chat: Chat, index: number, count = 4): Hit[] =>
  chat.messages.slice(Math.max(0, index - count), index + count + 1).map((message, offset) => ({ ...message, index: Math.max(0, index - count) + offset, marks: [] }));
