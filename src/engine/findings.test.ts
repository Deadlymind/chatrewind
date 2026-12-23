import { describe, expect, test } from "vitest";
import { DAY, dayOf } from "./clock";
import { barSize, compare, cutAt, daysOf, find, halvesOf, spansOf } from "./findings";
import { assemble, readText } from "./open";
import { marksOf, placeAt, read, search } from "./search";
import { cell, daysTable, peopleTable } from "./tables";
import type { Chat } from "./types";
import { fold, telling, withoutArticle, wordsOf } from "./words";

function open(text: string): Chat {
  const found = readText("chat.txt", text, { order: "auto" });
  if ("choices" in found) throw new Error("asked for a chat");
  return assemble([found]);
}
const day = (text: string) => Date.parse(text) / DAY;

describe("the figures", () => {
  test("nights, days in a row, who starts and compound emoji", () => {
    const found = find(open("12/30/24, 11:05 PM - A: hello\nworld\n12/31/24, 1:03 AM - B: hello 👩‍💻\n1/1/25, 9:05 AM - A: hi"));
    expect([found.nights.total, found.streaks[0].days, found.people[0].starts, found.emoji.total, found.emoji.top[0][0]]).toEqual([1, 3, 2, 1, "👩‍💻"]);
  });

  test("combining marks, keycaps, flags and skin tones", () => {
    const found = find(open("2025-1-1 10:00 - Ada: हिन्दी বাংলা 1️⃣ 🇮🇳 👨🏾‍💻"));
    expect([found.words.total, found.emoji.total]).toEqual([2, 3]);
  });

  test("a trade mark is no emoji, unless it is written as one", () => {
    expect(find(open("2025-1-1 10:00 - Ada: “Boots™” © 2025, ❤ ™️")).emoji).toEqual({ total: 2, top: [["™️", 1], ["❤️", 1]] });
  });

  test("a heart is a heart, whichever phone wrote it, and a flag of a region is one flag", () => {
    const [heart, plainHeart, smile] = ["\u2764\uFE0F", "\u2764", "\u263A\uFE0E"];
    const england = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}";
    // The last one asks to be shown as a letter.
    expect(find(open(`2025-1-1 10:00 - Ada: ${heart} ${plainHeart} ${heart} ${england} ${smile}`)).emoji).toEqual({ total: 4, top: [[heart, 3], [england, 1]] });
  });

  test("a number, a time and a word with a hidden joiner are one word each", () => {
    expect(wordsOf("10:30, or 3,594 on 24.12.? 1.5 at most")).toEqual(["10:30", "or", "3,594", "on", "24.12", "1.5", "at", "most"]);
    expect(wordsOf("می\u200Cخواهم بروم")).toHaveLength(2);
    expect(wordsOf("yes/no, a.b and well-known")).toEqual(["yes", "no", "a", "b", "and", "well", "known"]);
  });

  test("a very long night is thinned out evenly, and says so", () => {
    const chat = open(Array.from({ length: 1500 }, (_, index) => `${1 + Math.floor(index / 240)}/1/25, 0${Math.floor((index % 240) / 60)}:${String(index % 60).padStart(2, "0")} - A: a`).join("\n"));
    const { nights } = find(chat);
    expect([nights.total, nights.each, nights.minutes.length]).toEqual([1500, 3, 500]);
  });

  test("a day in a row crosses the end of the year", () => {
    expect(find(open("٣١/١٢/٢٠٢٤، ١١:٠٠ م - علي: سلام\n[2025-1-1, 12:00 a.m.] Sam: hello")).streaks[0].days).toBe(2);
  });

  const hour = open(["1/3/25, 09:59 - A: a", "1/3/25, 10:00 - B: b", "1/3/25, 10:20 - A: c", "1/3/25, 10:59 - A: d", "1/3/25, 11:00 - A: e", "20/3/25, 11:00 - B: f"].join("\n"));
  test("the busiest hour runs from full hour to full hour", () => {
    const { hour: busiest } = find(hour);
    expect([new Date(busiest.at).toISOString().slice(0, 16), busiest.total, busiest.minutes[0], busiest.minutes[20], busiest.minutes[59]]).toEqual(["2025-03-01T10:00", 3, 1, 1, 1]);
  });

  test("the longest silence, and who ended it", () => {
    const chat = hour;
    const [gap] = find(chat).silences;
    expect([(gap.to - gap.from) / DAY, chat.people[gap.who]]).toEqual([19, "B"]);
  });

  test("a conversation begins after eight hours of silence, and the first other person answers", () => {
    const chat = open(["1/3/25, 08:00 - A: a", "1/3/25, 08:01 - A: b", "1/3/25, 08:03 - B: c", "1/3/25, 08:04 - C: d", "1/3/25, 16:04 - B: e", "1/3/25, 16:10 - A: f"].join("\n"));
    const found = find(chat);
    const of = (name: string) => found.people.find((person) => person.name === name);
    expect([found.conversations, of("A")?.starts, of("B")?.starts, of("B")?.firsts, of("A")?.firsts, of("C")?.firsts]).toEqual([2, 1, 1, 1, 1, 0]);
  });

  test("the usual reply time is a median, and needs three answers", () => {
    const chat = open(["1/3/25, 08:00 - A: a", "1/3/25, 08:01 - B: b", "1/3/25, 08:02 - A: c", "1/3/25, 08:05 - B: d", "1/3/25, 08:06 - A: e", "1/3/25, 08:26 - B: f"].join("\n"));
    const found = find(chat);
    expect([found.people.find((person) => person.name === "B")?.reply, found.people.find((person) => person.name === "A")?.reply]).toEqual([180, -1]);
  });

  test("where a file knows no seconds, the reply time is told in whole minutes", () => {
    // B answers after 1, 1, 2 and 2 minutes. The middle would be a minute and a half that nobody measured.
    const calm = open(["1/3/25, 08:00 - A: a", "1/3/25, 08:01 - B: b", "1/3/25, 08:02 - A: c", "1/3/25, 08:03 - B: d", "1/3/25, 08:04 - A: e", "1/3/25, 08:06 - B: f", "1/3/25, 08:07 - A: g", "1/3/25, 08:09 - B: h"].join("\n"));
    expect(find(calm).people.find(({ name }) => name === "B")?.reply).toBe(120);
    const exact = open(["08:00:10] A: a", "08:01:00] B: b", "08:02:10] A: c", "08:03:05] B: d", "08:04:10] A: e", "08:05:10] B: f"].map((rest) => `[1/3/25, ${rest}`).join("\n"));
    expect(find(exact).people.find(({ name }) => name === "B")?.reply).toBe(55);
  });

  test("members keep their number when another person leads a year", () => {
    const chat = open(["1/3/24, 08:00 - Ada: a", "2/3/24, 08:00 - Ada: b", "3/3/24, 08:00 - Ada: c", "1/3/25, 08:00 - Bob: d", "2/3/25, 08:00 - Bob: e", "3/3/25, 08:00 - Ada: f"].join("\n"));
    const found = find(chat, { first: day("2025-01-01"), last: day("2025-12-31") });
    expect(found.people.map(({ name, id }) => [name, id])).toEqual([
      ["Bob", 1],
      ["Ada", 0],
    ]);
  });

  test("the word of a month leaves out names, addresses, links and what was said only twice", () => {
    const say = (text: string, times: number, month: number) => Array.from({ length: times }, (_, index) => `${index + 1}/${month}/25, 08:00 - Theodor: ${text}`);
    const chat = open([...say("tent", 4, 4), ...say("Theodor", 5, 4), ...say("ada@example.com https://rocket.example/rocket", 6, 4), ...say("twice", 2, 4), ...say("canoe", 4, 5)].join("\n"));
    expect(find(chat).words.spans.map(({ word, messages }) => [word, messages])).toEqual([
      ["tent", 4],
      ["canoe", 4],
    ]);
  });

  test("the word of a month gives nobody away, whatever is put behind the name", () => {
    const say = (text: string, times: number) => Array.from({ length: times }, (_, index) => `${index + 1}/4/25, 08:0${times} - ${index % 2 ? "Quilla Zandt" : "Bram Ostrov"}: ${text}`);
    const chat = open([...say("Quillas", 9), ...say("Ostrov’s", 8), ...say("Quill", 7), ...say("zandt", 6), ...say("lake", 5)].join("\n"));
    const { words } = find(chat);
    expect(words.spans.map(({ word, messages }) => [word, messages])).toEqual([["lake", 5]]);
    expect(words.top).toEqual([["lake", 5]]);
  });

  test("the most used words count messages, and a word needs two of them", () => {
    const chat = open(["1/3/25, 08:00 - A: Boots, boots and more boots", "1/3/25, 08:01 - B: which boots?", "1/3/25, 08:02 - A: The Alps", "2/3/25, 08:00 - B: Alps it is", "2/3/25, 08:01 - A: once"].join("\n"));
    expect(find(chat).words.top).toEqual([
      ["Alps", 2],
      ["boots", 2],
    ]);
  });

  test("a tape of one evening is measured in minutes", () => {
    expect([barSize(365), barSize(90), barSize(30), barSize(3), barSize(1)]).toEqual([1, 1 / 2, 1 / 4, 1 / 48, 1 / 144]);
    const { bars, perDay } = find(open("1/3/25, 20:00 - A: a\n1/3/25, 20:05 - B: b\n1/3/25, 23:59 - A: c"));
    expect([perDay, bars.counts.length, bars.counts[120], bars.counts[143]]).toEqual([[3], 144, 2, 1]);
  });

  test("long chats are cut into quarters and years", () => {
    expect(spansOf({ first: day("2025-01-15"), last: day("2025-12-31") })).toHaveLength(12);
    expect(spansOf({ first: day("2024-01-01"), last: day("2025-12-31") }).map(({ unit }) => unit)).toEqual(Array(8).fill("quarter"));
    expect(spansOf({ first: day("2019-06-01"), last: day("2025-12-31") }).map(({ unit }) => unit)).toEqual(Array(7).fill("year"));
  });
});

describe("two parts compared", () => {
  test("every part is measured by itself", () => {
    const chat = open(["1/3/25, 08:00 - A: a 😀", "2/3/25, 08:00 - A: b", "3/3/25, 02:00 - B: c", "3/3/25, 02:30 - B: d 🎉", "4/3/25, 02:00 - B: e"].join("\n"));
    const [before, after] = compare(chat, cutAt(daysOf(chat), day("2025-03-03")));
    expect([before.total, before.perDay, before.hour, before.nights, before.who, before.emoji]).toEqual([2, 1, 8, 0, 1, "😀"]);
    expect([after.total, after.perDay, after.hour, after.nights, after.who, after.emoji]).toEqual([3, 1.5, 2, 3, 0, "🎉"]);
  });
  test("an odd day goes to the first half", () => {
    expect(halvesOf({ first: 1, last: 5 })).toEqual([
      { first: 1, last: 3 },
      { first: 4, last: 5 },
    ]);
  });
});

describe("searching", () => {
  const chat = open(["1/3/25, 08:00 - A: Café or tea", "2/3/25, 08:00 - B: the cafe is closed", "2/3/25, 09:00 - A: tea then", "9/3/25, 08:00 - B: CAFÉ again"].join("\n"));
  const all = daysOf(chat);
  test("finds words without minding accents and capitals, and marks them as they were written", () => {
    const found = search(chat, "cafe", all);
    expect(found.total).toBe(3);
    expect(found.hits.map(({ text, marks }) => marks.map(([from, to]) => text.slice(from, to)))).toEqual([["Café"], ["cafe"], ["CAFÉ"]]);
    expect(found.days).toEqual([
      [day("2025-03-01"), 1],
      [day("2025-03-02"), 1],
      [day("2025-03-09"), 1],
    ]);
  });
  test("signs that make another letter count, and it does not matter how an apostrophe was written", () => {
    expect([fold("Straße"), fold("Łódź"), fold("don’t"), fold("Ёлка"), fold("Đi")]).toEqual(["strasse", "lodz", "don't", "елка", "di"]);
    expect(fold("がき")).not.toBe(fold("かき"));
    expect(fold("पानी")).not.toBe(fold("पान"));
    expect(marksOf("Auf der Straße", ["strasse"])).toEqual([[8, 14]]);
  });
  test("wants every word, or a phrase in quotation marks", () => {
    expect([search(chat, "tea cafe", all).total, search(chat, '"cafe is"', all).total, search(chat, "“tea cafe”", all).total, search(chat, "  ", all).total]).toEqual([1, 1, 0, 0]);
  });
  test("keeps to one person and to the period", () => {
    expect(search(chat, "cafe", all, chat.people.indexOf("B")).total).toBe(2);
    expect(search(chat, "cafe", { first: day("2025-03-02"), last: day("2025-03-08") }).total).toBe(1);
  });
  test("says where somebody is named, so that a covered name is covered there too", () => {
    const talk = open(["1/3/25, 08:00 - Bram Ostrov: Quillas plan is good", "1/3/25, 08:01 - Quilla: ask @Bram Ostrov, or bram.ostrov@example.com", "1/3/25, 08:02 - Quilla: a lake in March"].join("\n"));
    const named = read(talk, 0, 3).map(({ text, names }) => names.map(([from, to, who]) => [text.slice(from, to), talk.people[who]]));
    expect(named).toEqual([[["Quillas", "Quilla"]], [["Bram Ostrov", "Bram Ostrov"], ["bram.ostrov", "Bram Ostrov"]], []]);
    expect(search(talk, "plan", daysOf(talk)).hits[0].names).toEqual([[0, 7, talk.people.indexOf("Quilla")]]);
  });
  test("opens the chat at a moment", () => {
    const at = placeAt(chat, Date.parse("2025-03-02T08:30Z"));
    expect(read(chat, at, 2).map(({ text, at: when }) => [text, dayOf(when)])).toEqual([
      ["tea then", day("2025-03-02")],
      ["CAFÉ again", day("2025-03-09")],
    ]);
  });
});

describe("words and tables", () => {
  test("laughter and numbers stand for no month", () => {
    expect(["hahaha", "jajaja", "lol", "hmmmm", "2025", "ok"].filter(telling)).toEqual(["hmmmm"]);
    expect(["l'arbre", "L'Albero", "dell'acqua", "aujourd'hui", "don't", "it's", "d'a"].map(withoutArticle)).toEqual(["arbre", "Albero", "acqua", "aujourd'hui", "don't", "it's", "d'a"]);
    // Short words of languages whose words are short.
    expect(["나무", "비", "ㅋㅋ", "hồ", "mở", "xe", "地図", "雨"].filter(telling)).toEqual(["나무", "hồ", "mở", "地図"]);
    expect(wordsOf("Don’t panic, it's 3rd")).toEqual(["Don't", "panic", "it's", "3rd"]);
  });
  test("no cell is calculated by a spreadsheet", () => {
    expect(["=1+1", "+49 151", "@ada", 'say "hi", you', "plain"].map(cell)).toEqual(["'=1+1", "'+49 151", "'@ada", '"say ""hi"", you"', "plain"]);
  });
  test("one row for each person and one for each day", () => {
    const figures = find(open("1/3/25, 08:00 - Ada: a\n3/3/25, 08:00 - Ada: b"));
    expect(peopleTable(figures, () => "Member 1", ["Name", "Messages"]).split("\r\n")[1]).toBe("Member 1,2,2,2,0,,0,0,0,0");
    expect(daysTable(figures, ["Day", "Messages"])).toBe("\ufeffDay,Messages\r\n2025-03-01,1\r\n2025-03-02,0\r\n2025-03-03,1\r\n");
  });
});
