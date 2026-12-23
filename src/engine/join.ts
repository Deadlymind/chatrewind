// Several exports of one chat become one: what stands in two of them counts once. Phones do not
// write the same message alike: an iPhone knows the second, a photo is there or was left out, and
// a message may have been changed or deleted between the two exports.
import { MINUTE } from "./clock";
import { type Entry, type MediaKind, mediaKinds, type Reading } from "./types";

const isSent = ({ kind }: Entry): boolean => mediaKinds.includes(kind as MediaKind);
/** Letters and signs that programs write differently: spaces, and the signs of a WhatsApp mention. */
const plain = (text: string): string => text.normalize("NFC").replace(/[\s\u2066-\u2069]+/g, " ").trim();
const isSame = (one: Entry, other: Entry): boolean => one.kind === other.kind && plain(one.text) === plain(other.text);

/** What makes two versions of one message out of two entries of the same person, the surest sign first. */
const signs: ((one: Entry, other: Entry) => boolean)[] = [
  isSame,
  (one, other) => isSent(one) && isSent(other),
  (one, other) => one.edited !== other.edited && one.kind === "text" && other.kind === "text",
  (one, other) => (one.kind === "deleted") !== (other.kind === "deleted"),
];

/** The version that says more, or that came later. */
function better(one: Entry, other: Entry): Entry {
  const at = one.at % MINUTE ? one.at : other.at;
  if (one.kind === "deleted" || other.kind === "deleted") return { ...one, at, kind: "deleted", text: "" };
  if (one.kind === "text") return other.edited ? { ...other, at } : { ...one, at };
  const [exact, vague] = one.kind === "media" ? [other, one] : [one, other];
  return { ...exact, at, text: exact.text || vague.text };
}

const minuteOf = ({ at }: Entry): number => Math.floor(at / MINUTE);
const byMinute = (entries: readonly Entry[], places: readonly number[]): Map<string, number[]> => {
  const boxes = new Map<string, number[]>();
  for (const place of places) {
    const key = `${minuteOf(entries[place])}\n${entries[place].name}`;
    const box = boxes.get(key);
    if (box) box.push(place);
    else boxes.set(key, [place]);
  }
  return boxes;
};

/** Puts one more export into what is there already. Says how many messages were known. */
function add(all: Entry[], fresh: readonly Entry[]): number {
  const free = new Set(all.keys());
  let open = [...fresh.keys()];
  /** Pairs what is left over, each entry once and in the order of the file. */
  const pair = (isOne: (one: Entry, other: Entry) => boolean, shift: number) => {
    const boxes = byMinute(all, [...free]);
    open = open.filter((place) => {
      const entry = fresh[place];
      const box = boxes.get(`${minuteOf(entry) + shift}\n${entry.name}`);
      const at = box?.findIndex((one) => isOne(all[one], entry)) ?? -1;
      if (!box || at < 0) return true;
      const [found] = box.splice(at, 1);
      free.delete(found);
      all[found] = better(all[found], entry);
      return false;
    });
  };
  for (const isOne of signs) if (open.length) pair(isOne, 0);
  // Two phones receive a message seconds apart, and between them a minute may begin.
  for (const shift of [-1, 1]) if (open.length && open.length < fresh.length) pair(isSame, shift);
  for (const place of open) all.push(fresh[place]);
  return fresh.length - open.length;
}

/** Some programs write the newest message first. Within one minute only that tells the order. */
function forward(entries: readonly Entry[]): Entry[] {
  let steps = 0;
  for (let index = 1; index < entries.length; index += 1) steps += Math.sign(entries[index].at - entries[index - 1].at);
  return steps < 0 ? [...entries].reverse() : [...entries];
}

export function join(readings: readonly Reading[]): { entries: Entry[]; notices: number } {
  const [first, ...others] = readings;
  const entries = forward(first.entries);
  let { notices } = first;
  for (const other of others) {
    const known = add(entries, forward(other.entries));
    // The lines of the app itself stand in both files as well.
    notices = known ? Math.max(notices, other.notices) : notices + other.notices;
  }
  return { entries, notices };
}
