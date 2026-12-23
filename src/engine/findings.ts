// Everything the posters and the tables say about a stretch of a chat.
import { DAY, HOUR, MINUTE, dayOf, monthsBetween, weekdayOf } from "./clock";
import { namesOf } from "./names";
import { stopWords } from "./stopwords";
import { type Chat, type MediaKind, type Message, mediaKinds } from "./types";
import { emojiOf, sitesOf, telling, withoutArticle, withoutLinks, wordsOf } from "./words";

/** After this much silence the next message starts a new conversation. */
const PAUSE = 8 * HOUR;
/** The night runs from midnight to this hour. */
const NIGHT_END = 5;
/** So many answers it takes before a median says anything. */
const ENOUGH = 3;

/** Whole days, both included, counted from 1 January 1970. */
export type Days = { first: number; last: number };

type Person = {
  /** The place in the whole chat, so that member 3 stays member 3 in every period. */
  id: number;
  name: string;
  messages: number;
  words: number;
  /** Conversations this person began. */
  starts: number;
  /** Conversations in which this person was the first to answer. */
  firsts: number;
  /** Median seconds until this person answers somebody else, or -1. 0 is an answer in the same minute, where the file knows only minutes. */
  reply: number;
  nights: number;
  emoji: number;
  media: number;
  links: number;
};

type Span = Days & { unit: "month" | "quarter" | "year" };
type WordOfSpan = Span & { word: string; messages: number };

export type Findings = Days & {
  total: number;
  people: Person[];
  perDay: number[];
  /** What is drawn on the tape: the messages of each day, or of finer steps when there are few days. */
  bars: { size: number; counts: number[] };
  activeDays: number;
  /** Messages by hour of the day. */
  hours: number[];
  /** Messages by weekday, Monday first, and hour. */
  week: number[][];
  /** The clock hour with the most messages, minute by minute. */
  hour: { at: number; total: number; minutes: number[] };
  /** The day with the most messages and who wrote them, one after the other. */
  day: { day: number; total: number; order: number[]; each: number };
  /** The longest pauses. `who` ended them. */
  silences: { from: number; to: number; who: number }[];
  /** The longest runs of days with at least one message. */
  streaks: { first: number; days: number }[];
  conversations: number;
  /** Messages between midnight and five: how many, and the minute after midnight of each. Of very many only every second, third and so on is kept. */
  nights: { total: number; minutes: number[]; each: number };
  emoji: { total: number; top: [string, number][] };
  media: Record<MediaKind, number>;
  mediaTotal: number;
  links: { total: number; sites: [string, number][] };
  /** `top` are the words that stand in the most messages, however they are spread. */
  words: { total: number; spans: WordOfSpan[]; top: [string, number][] };
  /** Median seconds until anybody answers, or -1. */
  reply: number;
  /** The day that shows best what has no single day of its own. */
  places: Places;
};

type Places = {
  /** Half of the first answers of the quickest person had been given by then. */
  first: number;
  /** The same for the conversations of whoever starts most of them. */
  starter: number;
  /** Half of all messages had been written by then. */
  share: number;
  night: number;
  media: number;
  emoji: number;
  /** The day on which the usual hour was fullest. */
  week: number;
};

export const daysOf = (chat: Chat): Days => ({ first: dayOf(chat.messages[0].at), last: dayOf(chat.messages[chat.messages.length - 1].at) });

/** The place of the first message on or after this day. */
export function placeOf(messages: readonly Message[], day: number): number {
  let low = 0;
  let high = messages.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (messages[middle].at < day * DAY) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function median(numbers: number[]): number {
  if (numbers.length < ENOUGH) return -1;
  const sorted = Float64Array.from(numbers).sort();
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Most phones write down the minute and not the second. A median between two such times would only pretend to know better. */
function medianReply(seconds: number[], messages: readonly Message[]): number {
  const middle = median(seconds);
  if (middle < 0) return middle;
  const exact = messages.reduce((sum, { at }) => sum + (at % MINUTE ? 1 : 0), 0);
  return exact * 2 >= messages.length ? Math.max(1, middle) : Math.round(middle / 60) * 60;
}

/** Cuts a stretch into at most a dozen or so months, quarters or years. */
export function spansOf({ first, last }: Days): Span[] {
  const months = monthsBetween(first, last);
  const unit = months.length <= 14 ? "month" : months.length <= 42 ? "quarter" : "year";
  const step = unit === "month" ? 1 : unit === "quarter" ? 3 : 12;
  const heads = months.filter(({ month }, index) => index === 0 || month % step === 0);
  return heads.map((head, index) => ({ unit, first: Math.max(first, head.day), last: Math.min(last, (heads[index + 1]?.day ?? last + 1) - 1) }));
}

/** How many days one bar on the tape stands for, so that even a single evening fills a tape. */
export const barSize = (days: number): number => [1, 1 / 2, 1 / 4, 1 / 8, 1 / 24, 1 / 48].find((size) => days / size >= 120) ?? 1 / 144;

type Tally = { texts: number; words: Map<string, number> };
/** Counts in how many texts each word stands, and how it was usually written. */
class WordCounter {
  readonly tallies: Tally[];
  private readonly capitals = new Map<string, number>();
  private readonly all = new Map<string, number>();
  /** Asked only about the words that are chosen: it takes longer than counting them. */
  private readonly isName: (word: string) => boolean;
  constructor(size: number, people: readonly string[]) {
    this.tallies = Array.from({ length: size }, () => ({ texts: 0, words: new Map() }));
    this.isName = namesOf(people);
  }
  add(place: number, words: readonly string[]): void {
    const tally = this.tallies[place];
    if (!tally) return;
    tally.texts += 1;
    const seen = new Set<string>();
    for (const written of words) {
      const word = withoutArticle(written);
      const small = word.toLowerCase();
      if (seen.has(small) || stopWords.has(small) || (word !== written && stopWords.has(written.toLowerCase())) || !telling(small)) continue;
      seen.add(small);
      tally.words.set(small, (tally.words.get(small) ?? 0) + 1);
      this.all.set(small, (this.all.get(small) ?? 0) + 1);
      if (small !== word) this.capitals.set(small, (this.capitals.get(small) ?? 0) + 1);
    }
  }
  /**
   * The word that sets each part apart from all others, by the likelihood ratio of its counts
   * (Dunning's G²): common enough to mean something, and much rarer elsewhere. No word twice.
   */
  telling(least = 3): ({ word: string; messages: number } | undefined)[] {
    const texts = this.tallies.reduce((sum, tally) => sum + tally.texts, 0);
    const found: { place: number; word: string; messages: number; weight: number }[] = [];
    this.tallies.forEach((tally, place) => {
      for (const [word, here] of tally.words) {
        if (here < least) continue;
        const total = this.all.get(word) ?? here;
        const elsewhere = total - here;
        const expected = (total * tally.texts) / texts;
        if (here <= expected && this.tallies.length > 1) continue;
        const weight = this.tallies.length === 1 ? here : 2 * (here * Math.log(here / expected) + (elsewhere ? elsewhere * Math.log(elsewhere / (total - expected)) : 0));
        found.push({ place, word, messages: here, weight });
      }
    });
    found.sort((a, b) => b.weight - a.weight || b.messages - a.messages || (a.word < b.word ? -1 : 1));
    const result: ({ word: string; messages: number } | undefined)[] = this.tallies.map(() => undefined);
    const used = new Set<string>();
    for (const { place, word, messages } of found) {
      if (result[place] || used.has(word) || this.isName(word)) continue;
      used.add(word);
      result[place] = { word: this.written(word), messages };
    }
    return result;
  }
  /** The words that stand in the most texts, and in more than one. */
  common(size: number): [string, number][] {
    const found: [string, number][] = [];
    for (const [word, texts] of top(this.all, this.all.size)) {
      if (texts < 2 || found.length === size) break;
      if (!this.isName(word)) found.push([this.written(word), texts]);
    }
    return found;
  }
  /** With a capital if it nearly always had one. */
  private written(word: string): string {
    return (this.capitals.get(word) ?? 0) > (this.all.get(word) ?? 0) * 0.7 ? word[0].toUpperCase() + word.slice(1) : word;
  }
}

const top = (counts: Map<string, number>, size: number): [string, number][] => [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, size);

/** The place of the largest number, the first one if there are several. */
const largest = (list: readonly number[]): number => list.reduce((most, count, index) => (count > list[most] ? index : most), 0);

/** Keeps the largest few of many. */
function keepLargest<T>(list: T[], item: T, size: number, by: (item: T) => number): void {
  if (list.length === size && by(item) <= by(list[size - 1])) return;
  list.push(item);
  list.sort((a, b) => by(b) - by(a));
  if (list.length > size) list.pop();
}

export function find(chat: Chat, days: Days = daysOf(chat), progress?: (done: number) => void): Findings {
  const { messages } = chat;
  const from = placeOf(messages, days.first);
  const to = placeOf(messages, days.last + 1);
  const spans = spansOf(days);
  const counter = new WordCounter(spans.length, chat.people);
  const people: Person[] = chat.people.map((name, id) => ({ id, name, messages: 0, words: 0, starts: 0, firsts: 0, reply: -1, nights: 0, emoji: 0, media: 0, links: 0 }));
  const replies: number[][] = chat.people.map(() => []);
  const allReplies: number[] = [];
  const perDay = new Array<number>(days.last - days.first + 1).fill(0);
  const size = barSize(perDay.length);
  // Whole milliseconds, so that nothing falls into the step before its own.
  const step = Math.round(size * DAY);
  const counts = size === 1 ? perDay : new Array<number>(Math.round(perDay.length / size)).fill(0);
  const hours = new Array<number>(24).fill(0);
  const week = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const media = Object.fromEntries(mediaKinds.map((kind) => [kind, 0])) as Record<MediaKind, number>;
  const emoji = new Map<string, number>();
  const sites = new Map<string, number>();
  const silences: Findings["silences"] = [];
  const nightMinutes: number[] = [];
  const nightDays = perDay.map(() => 0);
  const mediaDays = perDay.map(() => 0);
  const startDays: number[][] = chat.people.map(() => []);
  const firstDays: number[][] = chat.people.map(() => []);
  let conversations = 0;
  let opener = -1;
  let words = 0;
  let emojiTotal = 0;
  let mediaTotal = 0;
  let links = 0;
  let span = 0;
  let best = { at: 0, total: 0, from: from };
  let hourAt = -1;
  let hourFrom = from;

  for (let index = from; index < to; index += 1) {
    const { at, who, text, kind } = messages[index];
    const person = people[who];
    const day = dayOf(at);
    const hour = Math.floor((at - day * DAY) / HOUR);
    const before = messages[index - 1];
    person.messages += 1;
    perDay[day - days.first] += 1;
    if (size < 1) counts[Math.floor((at - days.first * DAY) / step)] += 1;
    hours[hour] += 1;
    week[weekdayOf(day)][hour] += 1;

    const thisHour = Math.floor(at / HOUR);
    if (thisHour !== hourAt) {
      hourAt = thisHour;
      hourFrom = index;
    }
    if (index - hourFrom + 1 > best.total) best = { at: thisHour * HOUR, total: index - hourFrom + 1, from: hourFrom };

    if (!before || at - before.at >= PAUSE) {
      conversations += 1;
      person.starts += 1;
      startDays[who].push(day);
      opener = who;
    } else if (before.who !== who) {
      const wait = (at - before.at) / 1000;
      replies[who].push(wait);
      allReplies.push(wait);
      if (opener >= 0 && opener !== who) {
        person.firsts += 1;
        firstDays[who].push(day);
        opener = -1;
      }
    }
    if (before && index > from) keepLargest(silences, { from: before.at, to: at, who }, 5, (gap) => gap.to - gap.from);

    if (hour < NIGHT_END) {
      person.nights += 1;
      nightDays[day - days.first] += 1;
      nightMinutes.push(Math.floor((at - day * DAY) / MINUTE));
    }
    if (kind in media) {
      media[kind as MediaKind] += 1;
      mediaTotal += 1;
      mediaDays[day - days.first] += 1;
      person.media += 1;
    }
    if (text) {
      for (const mark of emojiOf(text)) {
        emoji.set(mark, (emoji.get(mark) ?? 0) + 1);
        emojiTotal += 1;
        person.emoji += 1;
      }
      for (const site of sitesOf(text)) {
        sites.set(site, (sites.get(site) ?? 0) + 1);
        links += 1;
        person.links += 1;
      }
      const found = wordsOf(withoutLinks(text));
      words += found.length;
      person.words += found.length;
      while (span < spans.length - 1 && day > spans[span].last) span += 1;
      counter.add(span, found);
    }
    if (progress && (index - from) % 20_000 === 0) progress((index - from) / (to - from));
  }

  const minutes = new Array<number>(60).fill(0);
  for (let index = best.from; index < best.from + best.total; index += 1) minutes[Math.floor((messages[index].at - best.at) / MINUTE)] += 1;

  const fullest = largest(perDay);
  const start = placeOf(messages, days.first + fullest);
  // One dot stands for one message, or for two or more when there are too many to draw.
  const each = Math.max(1, Math.ceil(perDay[fullest] / 1200));
  const order = Array.from({ length: Math.ceil(perDay[fullest] / each) }, (_, index) => messages[start + index * each].who);
  const eachNight = Math.max(1, Math.ceil(nightMinutes.length / 600));

  const streaks: Findings["streaks"] = [];
  for (let index = 0, run = 0; index <= perDay.length; index += 1) {
    if (perDay[index]) run += 1;
    else if (run) {
      keepLargest(streaks, { first: days.first + index - run, days: run }, 3, (streak) => streak.days);
      run = 0;
    }
  }
  const tellingWords = counter.telling();
  for (const person of people) person.reply = medianReply(replies[person.id], messages);

  // A second, quick walk for the two places that depend on what the first one found.
  const topEmoji = top(emoji, 8);
  const favourite = topEmoji[0]?.[0];
  /** What each way of writing it begins with. */
  const [sign] = favourite ?? "";
  const cells = week.flat();
  const cell = largest(cells);
  const emojiDays = perDay.map(() => 0);
  const cellDays = perDay.map(() => 0);
  for (let index = from; index < to; index += 1) {
    const { at, text } = messages[index];
    const day = dayOf(at);
    if (favourite && text.includes(sign) && emojiOf(text).includes(favourite)) emojiDays[day - days.first] += 1;
    if (weekdayOf(day) * 24 + Math.floor((at - day * DAY) / HOUR) === cell) cellDays[day - days.first] += 1;
  }
  const middle = (list: number[]) => list[list.length >> 1] ?? days.first;
  const longest = (lists: number[][]) => lists.reduce((most, list) => (list.length > most.length ? list : most), []);
  const places: Places = {
    first: middle(longest(firstDays)),
    starter: middle(longest(startDays)),
    share: dayOf(messages[from + ((to - from) >> 1)]?.at ?? days.first * DAY),
    night: days.first + largest(nightDays),
    media: days.first + largest(mediaDays),
    emoji: days.first + largest(emojiDays),
    week: days.first + largest(cellDays),
  };

  return {
    ...days,
    total: to - from,
    people: people.filter((person) => person.messages).sort((a, b) => b.messages - a.messages || a.id - b.id),
    perDay,
    bars: { size, counts },
    activeDays: perDay.filter(Boolean).length,
    hours,
    week,
    hour: { at: best.at, total: best.total, minutes },
    day: { day: days.first + fullest, total: perDay[fullest], order, each },
    silences,
    streaks,
    conversations,
    nights: { total: nightMinutes.length, minutes: nightMinutes.filter((_, index) => index % eachNight === 0), each: eachNight },
    emoji: { total: emojiTotal, top: topEmoji },
    media,
    mediaTotal,
    links: { total: links, sites: top(sites, 5) },
    words: { total: words, spans: spans.flatMap((one, index) => (tellingWords[index] ? [{ ...one, ...tellingWords[index] }] : [])), top: counter.common(12) },
    reply: medianReply(allReplies, messages),
    places,
  };
}

/** One side of a comparison. */
export type Part = Days & {
  total: number;
  /** Messages of each day. */
  days: number[];
  /** Messages per day, silent days included. */
  perDay: number;
  /** Days without a single message. */
  silent: number;
  /** The hour of the day with the most messages. */
  hour: number;
  reply: number;
  nights: number;
  longest: number;
  /** Who wrote most, as a place in the whole chat. */
  who: number;
  word?: string;
  emoji?: string;
};

export type Sides = [Days, Days];
/** The days before `cut`, and the days from it on. */
export const cutAt = ({ first, last }: Days, cut: number): Sides => [
  { first, last: cut - 1 },
  { first: cut, last },
];
/** Two halves. An odd day goes to the first one. */
export const halvesOf = (days: Days): Sides => cutAt(days, days.first + Math.ceil((days.last - days.first + 1) / 2));

/** Measures two stretches of a chat in the same way. */
export function compare(chat: Chat, sides: Sides): [Part, Part] {
  const counter = new WordCounter(2, chat.people);
  const parts = sides.map((side, place): Part => {
    const from = placeOf(chat.messages, side.first);
    const to = placeOf(chat.messages, side.last + 1);
    const hours = new Array<number>(24).fill(0);
    const people = new Array<number>(chat.people.length).fill(0);
    const days = new Array<number>(Math.max(1, side.last - side.first + 1)).fill(0);
    const waits: number[] = [];
    const emoji = new Map<string, number>();
    let nights = 0;
    let longest = 0;
    for (let index = from; index < to; index += 1) {
      const { at, who, text } = chat.messages[index];
      const day = dayOf(at);
      const hour = Math.floor((at - day * DAY) / HOUR);
      const before = index > from ? chat.messages[index - 1] : undefined;
      hours[hour] += 1;
      people[who] += 1;
      days[day - side.first] += 1;
      if (hour < NIGHT_END) nights += 1;
      if (before) {
        longest = Math.max(longest, at - before.at);
        if (before.who !== who && at - before.at < PAUSE) waits.push((at - before.at) / 1000);
      }
      for (const mark of emojiOf(text)) emoji.set(mark, (emoji.get(mark) ?? 0) + 1);
      if (text) counter.add(place, wordsOf(withoutLinks(text)));
    }
    return { ...side, total: to - from, days, perDay: (to - from) / days.length, silent: days.filter((count) => !count).length, hour: largest(hours), reply: medianReply(waits, chat.messages), nights, longest, who: largest(people), emoji: top(emoji, 1)[0]?.[0] };
  });
  const [first, second] = counter.telling();
  parts[0].word = first?.word;
  parts[1].word = second?.word;
  return [parts[0], parts[1]];
}
