// Figures larger and words longer than a chat is likely to bring, for the tests that measure
// whether everything stays on the paper.
import type { Figures } from "../src/posters/scenes";

const many = 4321;
const times = (count: number) => count * many;
const day = 86_400_000;

/** The same chat, 4,321 times as loud: eight digits in the total, five in the smallest corner. */
export function swollen(club: Figures, words: readonly string[]): Figures {
  const [silence] = club.silences;
  return {
    ...club,
    total: times(club.total),
    conversations: times(club.conversations),
    people: club.people.map((person) => ({ ...person, messages: times(person.messages), starts: times(person.starts), firsts: times(person.firsts), nights: times(person.nights), emoji: times(person.emoji), media: times(person.media), links: times(person.links), reply: person.reply < 0 ? -1 : 100_000 + person.id })),
    hour: { ...club.hour, at: club.hour.at - (club.hour.at % day) + day - 3_600_000, total: times(club.hour.total) },
    day: { ...club.day, total: times(club.day.total) },
    silences: [{ ...silence, from: (club.first + 30) * day + 1, to: (club.first + 340) * day }],
    streaks: [{ first: club.first, days: 12_345 }],
    nights: { ...club.nights, total: times(club.nights.total) },
    emoji: { total: times(club.emoji.total), top: club.emoji.top.map(([mark, count]) => [mark, times(count)]) },
    media: Object.fromEntries(Object.entries(club.media).map(([kind, count]) => [kind, times(count)])) as Figures["media"],
    mediaTotal: times(club.mediaTotal),
    links: { ...club.links, total: times(club.links.total) },
    words: { total: times(club.words.total), spans: club.words.spans.map((span, index) => ({ ...span, messages: times(span.messages), word: words[index % words.length] })), top: club.words.top.map(([, count], index) => [words[index % words.length], times(count)]) },
    ...(club.parts ? { parts: club.parts.map((part) => ({ ...part, total: times(part.total), perDay: times(part.perDay), word: words[0] })) as unknown as NonNullable<Figures["parts"]> } : {}),
  };
}

/** Names and words that are longer than a line, in letters of four kinds. */
export const longWords = {
  en: { names: ["Bartholomew Featherstonehaugh-Cholmondeley", "Jo"], words: ["misunderstandings", "congratulations", "straightforwardly"] },
  de: { names: ["Maximilian-Alexander Freiherr von Hohenstein", "Änne"], words: ["Donaudampfschifffahrtsgesellschaft", "Geschwindigkeitsbegrenzung", "Rechtsschutzversicherung"] },
  ru: { names: ["Константин Константинопольский", "Юля"], words: ["достопримечательность", "электрификация", "взаимопонимание"] },
  ar: { names: ["عبد الرحمن بن عبد العزيز الهاشمي", "منى"], words: ["المستشفيات", "والمسؤوليات", "الاستقلالية"] },
} as const;
