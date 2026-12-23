import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { find, halvesOf, compare, daysOf } from "@/engine/findings";
import { assemble, openFiles, readText } from "@/engine/open";
import type { Chat } from "@/engine/types";
import { setDictionary } from "@/i18n";
import { sampleText } from "@/sample";
import { sampleFile } from "@/sample-file";
import { longWords, swollen } from "../../e2e/extremes";
import { shorten, widthOf } from "./measure";
import * as say from "./say";
import { draw, drawDay, type Figures, formats, type Look, readable, trackIds } from "./scenes";
import type { Scene } from "./sheet";
import { stopsOf, tracks } from "./tracks";

const measure = (chat: Chat): Figures => {
  const days = daysOf(chat);
  return { ...find(chat), ...(days.last > days.first ? { parts: compare(chat, halvesOf(days)) } : {}) };
};
const opened = await openFiles([sampleFile()], { order: "dmy" });
if (!("chat" in opened)) throw new Error("the sample is one chat");
const club = measure(opened.chat);
const look: Look = { format: "portrait", names: false, words: false, dates: true, nicknames: {}, signed: true, rtl: false };
const open: Look = { ...look, names: true, words: true };
const textOf = (text: string, order: "dmy" | "auto" = "dmy"): Figures => {
  const found = readText("a.txt", text, { order });
  if ("choices" in found) throw new Error("one chat");
  return measure(assemble([found]));
};
const textsOf = (scene: Scene) => scene.shapes.flatMap((shape) => (shape.s === "text" ? [shape] : []));

describe("the club's year", () => {
  test("is what the front page says it is", () => {
    expect([club.total, club.perDay.length, club.activeDays]).toEqual([3594, 365, 311]);
    expect([new Date(club.hour.at).toISOString().slice(0, 13), club.hour.total]).toEqual(["2025-09-13T14", 159]);
    expect(Math.floor((club.silences[0].to - club.silences[0].from) / 86_400_000)).toBe(23);
    expect(club.streaks[0].days).toBe(95);
  });
  test("is about the same thing each month in every language", () => {
    // The tree of September has to be one and the same word in all its messages, or another word wins.
    const counts = (figures: Figures) => figures.words.spans.map(({ messages }) => messages).join(" ");
    const files = readdirSync("public/locales").filter((name) => name.endsWith(".json"));
    expect(files.length).toBeGreaterThan(18);
    try {
      for (const name of files) {
        setDictionary(name.slice(0, -5), JSON.parse(readFileSync(`public/locales/${name}`, "utf8")));
        expect(`${name} ${counts(textOf(sampleText()))}`).toBe(`${name} ${counts(club)}`);
      }
    } finally {
      setDictionary("en", {});
    }
  });
  test("has a poster for everything", () => {
    expect(trackIds.filter((id) => tracks[id].missing?.(club, open))).toEqual([]);
    const stops = stopsOf(club, open);
    expect(stops).toHaveLength(trackIds.length);
    const places = stops.map(({ place }) => place);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    places.slice(1).forEach((place, index) => {
      expect(place - places[index]).toBeGreaterThanOrEqual(4);
    });
  });
});

describe("what can be read", () => {
  const names = opened.chat.people;
  test.each(trackIds)("no name and no word stands on the covered poster “%s”", (id) => {
    for (const format of ["story", "portrait", "square"] as const) {
      const scene = draw(id, club, { ...look, format }, tracks[id].colour);
      const all = textsOf(scene).map(({ text }) => text).join("\n");
      for (const name of names) expect(all).not.toMatch(new RegExp(`\\b${name}\\b`));
      // "224 photos" on the poster about attachments is a word of this page and not of the chat.
      if (id !== "media") for (const { word } of club.words.spans) expect(all).not.toMatch(new RegExp(`\\b${word}\\b`));
    }
  });
  test("the check of the finished drawing counts them", () => {
    const scenes = (view: Look) => trackIds.map((id) => draw(id, club, view, tracks[id].colour));
    expect(readable(scenes(look), scenes(look), club)).toEqual({ names: 0, words: 0 });
    expect(readable(scenes(open), scenes(look), club)).toEqual({ names: 6, words: club.words.spans.length });
  });
  test("nicknames stand on the tape instead of a number", () => {
    const [first] = club.people;
    const scene = draw("share", club, { ...look, nicknames: { [first.id]: "Captain" } }, "white");
    const texts = textsOf(scene).map(({ text }) => text);
    expect(texts).toContain("Captain");
    expect(texts.some((text) => text.includes(first.name))).toBe(false);
  });
  const long = textOf(["Maximiliane von Hohenzollern-Sigmaringen", "Bartholomew Featherstonehaugh-Cholmondeley", "Ng"].flatMap((name, index) => [1, 2, 3].map((day) => `0${day}/03/2025, 0${7 + index}:00 - ${name}: hello`)).sort().join("\n"));
  const scenes = (figures: Figures, view: Look) => (["share", "starter"] as const).map((id) => draw(id, figures, view, "white"));
  test("a nickname that gives somebody away counts as a name", () => {
    const called = (nickname: string) => readable(scenes(long, { ...look, nicknames: { [long.people[0].id]: nickname } }), scenes(long, look), long).names;
    const [first] = long.people[0].name.split(" ");
    expect([called(`Captain ${first}`), called(`${first}s`), called("The baker")]).toEqual([1, 1, 0]);
  });
  test("a name that is cut to fit counts as well", () => {
    const drawn = scenes(long, { ...open, format: "story" });
    expect(drawn.flatMap(textsOf).some(({ text }) => text.endsWith("…"))).toBe(true);
    expect(readable(drawn, scenes(long, { ...look, format: "story" }), long).names).toBe(3);
  });
  test("dates can be left out", () => {
    for (const id of trackIds) {
      const texts = textsOf(draw(id, club, { ...look, dates: false }, tracks[id].colour)).map(({ text }) => text);
      expect(texts.filter((text) => /\b20\d\d\b/.test(text))).toEqual([]);
    }
  });
});

describe("the sentences are true", () => {
  test("who answers first has a share of all conversations, answered or not", () => {
    // Eleven conversations. Ben is the first other one in four of them, nobody else in any.
    const lines = Array.from({ length: 10 }, (_, index) => `${String(index + 1).padStart(2, "0")}/03/2025, 10:00 - Ada: morning`);
    const answers = [1, 2, 3, 4].map((day) => `0${day}/03/2025, 10:05 - Ben: hi`);
    const figures = textOf([...lines, ...answers, "11/03/2025, 23:00 - Cleo: late"].sort().join("\n"));
    expect([figures.conversations, tracks.first.brief(figures, open), tracks.first.says(figures, open)]).toEqual([11, "36%", "Ben answers first in 36% of all conversations"]);
  });
  test("an answer in the same minute did not come after 0 seconds", () => {
    const figures = textOf([1, 2, 3, 4].flatMap((minute) => [`01/03/2025, 10:0${minute} - Ada: a`, `01/03/2025, 10:0${minute} - Ben: b`]).join("\n"));
    expect([tracks.first.brief(figures, open), tracks.first.says(figures, open)]).toEqual(["< 1 min", "Ben usually answers within a minute"]);
    expect([say.length(0), say.length(1), say.length(60)]).toEqual(["under a minute", "1 second", "1 minute"]);
  });
  test("all is said only of all, and nothing only of nothing", () => {
    expect([[996, 1000], [4, 10_000], [1, 1], [1, 3], [0, 5], [1, 200]].map(([part, whole]) => say.percent(part, whole))).toEqual(["99.6%", "<0.1%", "100%", "33%", "0%", "0.5%"]);
  });
  test("one message is one message", () => {
    const texts = textsOf(draw("day", textOf("12/03/2025, 10:00 - Ada: hello"), look, "navy")).map(({ text }) => text);
    expect(texts).toContain("message on 12 March 2025");
  });
  test("with more people than colours the last colour is for all the others, and the poster says so", () => {
    const crowd = textOf(Array.from({ length: 60 }, (_, index) => `12/03/2025, 10:${String(index).padStart(2, "0")} - Person ${index % 20 < 8 ? index % 4 : index}: hello`).join("\n"));
    const pair = textOf("12/03/2025, 10:00 - Ada: hello\n12/03/2025, 10:01 - Ben: hello");
    const told = (figures: Figures) => textsOf(draw("day", figures, look, "navy")).map(({ text }) => text).join(" ");
    expect(told(crowd)).toMatch(/The [2-9] people who wrote most have a colour of their own/);
    expect(told(pair)).toContain("One dot for each message, one colour for each person");
  });
  // Between two busy weeks a silence of two days is a narrow gap, and a figure inside it could not be read.
  test.each([
    [29, "29"],
    [50, "2"],
    [75, "3"],
    [100, "4"],
  ])("a silence of %s hours is told in a large figure on every paper", (hours, figure) => {
    let at = Date.UTC(2025, 2, 1, 9);
    const lines = Array.from({ length: 40 }, (_, index) => {
      const line = `[${new Date(at).toISOString().slice(0, 19).replace("T", " ")}] ${index % 2 ? "Ada" : "Ben"}: hello`;
      at += (index === 20 ? hours : 6) * 3_600_000;
      return line;
    });
    const figures = textOf(lines.join("\n"), "auto");
    for (const format of Object.keys(formats) as Look["format"][]) {
      const texts = textsOf(draw("silence", figures, { ...look, format }, "navy"));
      expect(texts.filter(({ face, size }) => face === "figure" && size >= 240).map(({ text }) => text)).toEqual([figure]);
      expect(texts.filter(({ size }) => size < 28)).toEqual([]);
    }
  });
});

describe("long names", () => {
  test("are cut and not made too small to read, and telephone numbers keep their end", () => {
    const cut = (text: string, letters: number) => shorten(text, letters * widthOf("n", "text"), 1, "text");
    expect(cut("Ada", 20)).toBe("Ada");
    expect(cut("Bartholomew Featherstonehaugh", 12)).toMatch(/^Barthol\p{L}*…$/u);
    expect(cut("+49 170 5550142", 8)).toMatch(/^…\d*0142$/);
    // A family is one sign and is not cut into its members.
    expect(["…", "👨‍👩‍👧…", "👨‍👩‍👧👨‍👩‍👧…"]).toContain(cut("👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧", 4));
  });
});

// The widths these tests count with are compared with the real fonts in e2e/widths.spec.ts, and
// e2e/edges.spec.ts measures finished posters in the browser.
describe("nothing leaves the paper", () => {
  const inside = (scene: Scene) =>
    textsOf(scene).flatMap(({ text, x, y, size, face, weight, anchor }) => {
      const width = widthOf(text, face, weight) * size;
      // Where writing runs to the left, the start of a text is at its right.
      const left = anchor === "middle" ? x - width / 2 : (anchor === "start") !== scene.rtl ? x : x - width;
      const gap = face === "figure" ? 40 : 14;
      return left < gap || left + width > scene.width - gap || y - size * 0.7 < 0 || y > scene.height ? [`${text} ${Math.round(left)} to ${Math.round(left + width)}, ${Math.round(y)}`] : [];
    });
  // A chat of two people, one of a single evening, and one with very long names and large figures.
  const line = (at: number, name: string, text: string) => `[${new Date(at).toISOString().slice(0, 19).replace("T", " ")}] ${name}: ${text}`;
  const from = Date.parse("2023-01-01T07:00Z");
  const write = (count: number, step: number, people: string[]) => {
    const found = readText("a.txt", Array.from({ length: count }, (_, index) => line(from + index * step + (index % 7) * 1000, people[(index * 3 + (index >> 2)) % people.length], index % 5 ? "so many words 😀" : "photo.jpg (file attached)")).join("\n"), { order: "auto" });
    if ("choices" in found) throw new Error("one chat");
    return measure(assemble([found]));
  };
  const cases: [string, Figures][] = [
    ["the club", club],
    ["two people", write(400, 3 * 3_600_000, ["Ada", "Bob"])],
    ["one evening", write(60, 60_000, ["Ada", "Bob", "Cid"])],
    ["long names", write(30_000, 2_000_000, ["Maximiliane von Hohenzollern-Sigmaringen", "Bartholomew Featherstonehaugh", "Конституция Александровна", "Ng"])],
    ["eight digits and long words", swollen(club, Object.values(longWords).flatMap(({ words }) => words))],
  ];
  test("a period in which nobody begins a conversation has no poster about it", () => {
    // The party began in the old year. Of the new one there are three messages.
    const found = readText("a.txt", ["31/12/24, 23:50 - Ada: soon", "31/12/24, 23:58 - Bob: now", "1/1/25, 00:01 - Ada: happy new year", "1/1/25, 00:02 - Bob: you too", "1/1/25, 00:09 - Cid: and me"].join("\n"), { order: "dmy" });
    if ("choices" in found) throw new Error("one chat");
    const chat = assemble([found]);
    const figures: Figures = find(chat, { first: Date.UTC(2025, 0, 1) / 86_400_000, last: Date.UTC(2025, 0, 1) / 86_400_000 });
    expect([figures.total, figures.conversations]).toEqual([3, 0]);
    const there = trackIds.filter((id) => !tracks[id].missing?.(figures, open));
    expect(there).not.toContain("starter");
    for (const id of there) expect(draw(id, figures, open, tracks[id].colour).shapes.length).toBeGreaterThan(3);
  });
  test("one mark for each, or it says for how many", () => {
    const loud = write(9000, 4_000_000, ["Ada", "Bob", "Cid"]);
    const [nights, media, rays] = [loud.nights, tracks.media.means(loud), tracks.total.means(loud)];
    expect(nights.minutes.length * nights.each).toBeGreaterThanOrEqual(nights.total);
    expect(tracks.night.means(loud)).toContain(nights.each > 1 ? `one star for every ${nights.each},` : "one star for each");
    expect(media).toMatch(/one shape for every \d+\./);
    expect(rays).toMatch(/one ray for every 2 days/);
    expect(tracks.media.means(club)).toContain("one shape for each");
  });
  test("a figure is as large as its paper allows, and no larger", () => {
    const figureOf = (total: number) => textsOf(draw("total", { ...club, total }, look, "tomato")).find(({ face }) => face === "figure");
    for (const total of [7, 214, 3594, 98_765, 1_234_567, 23_456_789]) {
      const shape = figureOf(total);
      if (!shape) throw new Error("no figure");
      const right = shape.x + widthOf(shape.text, "figure") * shape.size;
      expect(right).toBeLessThan(1080 - 71);
      // Large figures use the whole line.
      if (total > 3000) expect(right).toBeGreaterThanOrEqual(1080 - 73);
    }
  });
  test("every poster has a place of its own, and the whole tape comes last", () => {
    for (const [, figures] of cases) {
      const stops = stopsOf(figures, open);
      const { size, counts } = figures.bars;
      expect(stops[stops.length - 1].track).toBe("total");
      expect(stops[stops.length - 1].place).toBeLessThan(figures.perDay.length);
      stops.slice(1).forEach(({ place }, index) => {
        expect(place - stops[index].place).toBeGreaterThanOrEqual(0.6 * size);
      });
      // Whatever happened, happened between the first and the last message.
      if (size < 1) expect(stops[stops.length - 1].place).toBe((counts.findLastIndex(Boolean) + 0.5) * size);
    }
  });
  test("no name on any poster is too small to be read on a phone", () => {
    for (const [, figures] of cases.slice(0, 4))
      for (const view of [open, look])
        for (const format of Object.keys(formats) as Look["format"][])
          for (const id of trackIds.filter((id) => !tracks[id].missing?.(figures, view))) expect(textsOf(draw(id, figures, { ...view, format }, tracks[id].colour)).filter(({ size, face }) => face !== "emoji" && size < 23).map(({ text, size }) => `${id}: ${text} ${size}`)).toEqual([]);
  });
  for (const [name, figures] of cases)
    test.each(Object.keys(formats) as Look["format"][])(`${name}, %s`, (format) => {
      for (const view of [look, open, { ...open, rtl: true }]) {
        const drawn = trackIds.filter((id) => !tracks[id].missing?.(figures, view)).map((id) => draw(id, figures, { ...view, format }, tracks[id].colour));
        expect([...drawn, drawDay(figures, { ...view, format }, figures.first)].flatMap(inside)).toEqual([]);
      }
    });
});
