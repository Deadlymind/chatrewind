import { describe, expect, test } from "vitest";
import { find, halvesOf, compare, daysOf } from "@/engine/findings";
import { assemble, openFiles, readText } from "@/engine/open";
import type { Chat } from "@/engine/types";
import { sampleFile } from "@/sample-file";
import { longWords, swollen } from "../../e2e/extremes";
import { widthOf } from "./measure";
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
const textsOf = (scene: Scene) => scene.shapes.flatMap((shape) => (shape.s === "text" ? [shape] : []));

describe("the club's year", () => {
  test("is what the front page says it is", () => {
    expect([club.total, club.perDay.length, club.activeDays]).toEqual([3594, 365, 311]);
    expect([new Date(club.hour.at).toISOString().slice(0, 13), club.hour.total]).toEqual(["2025-09-13T14", 159]);
    expect(Math.floor((club.silences[0].to - club.silences[0].from) / 86_400_000)).toBe(23);
    expect(club.streaks[0].days).toBe(95);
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
  test("dates can be left out", () => {
    for (const id of trackIds) {
      const texts = textsOf(draw(id, club, { ...look, dates: false }, tracks[id].colour)).map(({ text }) => text);
      expect(texts.filter((text) => /\b20\d\d\b/.test(text))).toEqual([]);
    }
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
  for (const [name, figures] of cases)
    test.each(Object.keys(formats) as Look["format"][])(`${name}, %s`, (format) => {
      for (const view of [look, open, { ...open, rtl: true }]) {
        const drawn = trackIds.filter((id) => !tracks[id].missing?.(figures, view)).map((id) => draw(id, figures, { ...view, format }, tracks[id].colour));
        expect([...drawn, drawDay(figures, { ...view, format }, figures.first)].flatMap(inside)).toEqual([]);
      }
    });
});
