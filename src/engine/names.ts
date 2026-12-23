// Finds the names of people in what was written, also when they are declined or cut short:
// "Quillas", "Quilla's" and "Quill" all give Quilla away.
import { stopWords } from "./stopwords";
import { fold, wordsOf } from "./words";

/** One word of somebody's name, small and without accents. */
type Part = {
  who: number;
  word: string;
  /** The word that people call each other by. */
  first: boolean;
  /** "Will" and "May" are words of every day as well. */
  common: boolean;
};
type Someone = { id: number; name: string };

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const vowel = /[aeiouyаеиоуыэюя]$/;
/** What languages put behind a name: Annas, Hansens, Anię, Анной, Ayşeyi. "Mark" is not in "market". */
const ending = /^[aeiouynmswjаеиоуыэюямвй]*$/;
/** Chinese, Japanese and Korean names are short, and what follows them is written without a space. */
const dense = /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const flowing = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function partsOf({ id, name }: Someone): Part[] {
  const words = [...new Set(wordsOf(name).map(fold))].filter((word) => /\p{L}/u.test(word));
  const parts = words.map((word, index) => ({ who: id, word, first: index === 0, common: stopWords.has(word) }));
  const whole = fold(name.trim());
  // A Chinese or Japanese name comes in one piece, whatever a dictionary makes of it.
  return dense.test(whole) && !words.includes(whole) ? [{ who: id, word: whole, first: true, common: false }, ...parts] : parts;
}

/** Whether a word is this part of a name, perhaps with an ending. Both are small and without accents. */
function says(word: string, part: string): boolean {
  const [stem] = word.split("'");
  if (stem === part) return true;
  if (dense.test(part)) return part.length > 1 && stem.startsWith(part) && stem.length - part.length <= 2;
  if (part.length < 3 || !stem.startsWith(part.slice(0, -1))) return false;
  if (stem.startsWith(part)) return stem.length - part.length <= 2 && ending.test(stem.slice(part.length));
  // In Slavic languages the last vowel changes: Ania, Ani, Aniu.
  const rest = stem.slice(part.length - 1);
  return part.length > 3 && vowel.test(part) && rest.length > 0 && rest.length <= 2 && vowel.test(rest[0]) && ending.test(rest);
}

/** Says whether a word is, or gives away, the name of one of these people. Short forms count: better one word too many than a name on a poster. */
export function namesOf(people: readonly string[]): (word: string) => boolean {
  const parts = people.flatMap((name, id) => partsOf({ id, name })).filter(({ first, common }) => first || !common);
  const known = new Map<string, boolean>();
  return (word) => {
    let answer = known.get(word);
    if (answer === undefined) {
      const plain = fold(word);
      const [stem] = plain.split("'");
      answer = parts.some((part) => says(plain, part.word) || (stem.length > 2 && part.word.startsWith(stem)));
      known.set(word, answer);
    }
    return answer;
  };
}

/** Whether somebody's name stands in a text, such as a title, a nickname or an address. */
export function holdsName(text: string, people: readonly string[]): boolean {
  const isName = namesOf(people);
  const plain = fold(text);
  return wordsOf(text).some(isName) || people.some((name) => name.trim() !== "" && (plain.includes(fold(name.trim())) || partsOf({ id: 0, name }).some(({ word, common }) => !common && word.length > 3 && plain.includes(word))));
}

/**
 * Whose names can be read in some short texts, such as the lines of a poster: whole, in part, cut
 * short with "…", or inside a nickname. A telephone number is recognised by its last digits.
 */
export function namedIn(texts: readonly string[], people: readonly Someone[]): Set<number> {
  const words = new Set(texts.flatMap((text) => wordsOf(text).map(fold)));
  const cut = texts.flatMap((text) => [...text.matchAll(/(\S+)…/g)].map(([, word]) => fold(word)));
  const digits = texts.filter((text) => !/\p{L}/u.test(text)).map((text) => text.replace(/\D/g, "")).filter((text) => text.length > 3);
  const all = fold(texts.join("\n"));
  const named = new Set<number>();
  for (const one of people) {
    const whole = fold(one.name.trim());
    const parts = partsOf(one).filter(({ common, first, word }) => (first || !common) && (word.length > 2 || dense.test(word)));
    const isHere = (text: string) => (dense.test(text) ? all.includes(text) : new RegExp(String.raw`(?<![\p{L}\p{N}])${escaped(text)}(?![\p{L}\p{N}])`, "u").test(all));
    const number = /\p{L}/u.test(whole) ? "" : whole.replace(/\D/g, "");
    if (
      (whole && isHere(whole)) ||
      parts.some(({ word }) => [...words].some((said) => says(said, word)) || cut.some((said) => said.length > 1 && word.startsWith(said))) ||
      (number.length > 3 && digits.some((said) => number.endsWith(said) || said.endsWith(number)))
    )
      named.add(one.id);
  }
  return named;
}

/** A place in a text where somebody is named. */
export type Named = [from: number, to: number, who: number];
const run = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\u200c\u200d][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
/** Between two words of one name stand a space, or a sign as in bram.ostrov. */
const between = /^[\s._-]{0,2}$/;

/**
 * Looks for the people of a chat in its messages, so that a covered name is covered there too. A
 * surname or a second word needs its capital: whoever is saved as "Ada Work" does not make every "work" a name.
 */
export function nameFinder(people: readonly Someone[]): (text: string) => Named[] {
  const parts = people.flatMap(partsOf);
  const wholes = people
    .filter(({ name }) => name.trim().length > 1)
    .map(({ id, name }) => {
      const words = name.trim().split(/\s+/).map(escaped).join(String.raw`\s+`);
      return { who: id, pattern: new RegExp(dense.test(name.trim()) ? words : String.raw`(?<![\p{L}\p{N}])${words}(?![\p{L}\p{N}])`, "giu") };
    });
  const numbers = new Map(people.filter(({ name }) => !/\p{L}/u.test(name)).map(({ id, name }) => [name.replace(/\D/g, ""), id]));
  const known = new Map<string, Part[]>();
  const partsIn = (word: string): Part[] => {
    let answer = known.get(word);
    if (!answer) {
      const near = parts.filter((part) => says(word, part.word));
      // "Anna" is Anna and not a declined Ann.
      const exact = near.filter((part) => part.word === word);
      answer = exact.length ? exact : near;
      known.set(word, answer);
    }
    return answer;
  };
  return (text) => {
    if (!text) return [];
    const places: Named[] = [];
    const free = (from: number, to: number) => places.every(([start, end]) => to <= start || from >= end);
    for (const { who, pattern } of wholes) for (const { 0: found, index } of text.matchAll(pattern)) if (free(index, index + found.length)) places.push([index, index + found.length, who]);
    for (const { 0: written, index } of text.matchAll(run)) {
      const end = index + written.length;
      if (!free(index, end)) continue;
      const word = fold(written);
      const who = numbers.get(word);
      if (who !== undefined && word.length > 5) {
        places.push([index, end, who]);
        continue;
      }
      const capital = written[0].toLowerCase() === written[0].toUpperCase() || written[0] !== written[0].toLowerCase();
      const follows = (part: Part) => places.some(([, last, id]) => id === part.who && last < index && between.test(text.slice(last, index)));
      const found = partsIn(word).find((part) => (part.first && !part.common) || (capital && (part.first || !part.common)) || follows(part));
      if (found) {
        places.push([index, end, found.who]);
        continue;
      }
      // In an address names are small and grow together: bram.ostrov@…, …/bramostrov.
      const start = text.slice(0, index).search(/\S*$/);
      const token = /^\S*/.exec(text.slice(start))?.[0] ?? "";
      if (/[@/]|^www\./i.test(token)) {
        const inside = parts.find((part) => !part.common && part.word.length > 3 && word.includes(part.word));
        if (inside) places.push([index, end, inside.who]);
        continue;
      }
      // Without spaces a name stands in the middle of a line of letters.
      if (flowing.test(written)) for (const part of parts) if (part.word.length > 1 && dense.test(part.word)) for (const { index: at } of written.matchAll(new RegExp(part.word, "gu"))) if (free(index + at, index + at + part.word.length)) places.push([index + at, index + at + part.word.length, part.who]);
    }
    places.sort((a, b) => a[0] - b[0]);
    // "Bram" and "Ostrov" beside each other are one name.
    return places.reduce<Named[]>((joined, [from, to, who]) => {
      const last = joined[joined.length - 1];
      if (last?.[2] === who && between.test(text.slice(last[1], from))) last[1] = to;
      else joined.push([from, to, who]);
      return joined;
    }, []);
  };
}
