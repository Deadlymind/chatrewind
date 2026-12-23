import { describe, expect, test } from "vitest";
import { DAY } from "@/engine/clock";
import { schemeNames } from "@/posters/palette";
import { type TrackId, trackIds } from "@/posters/scenes";
import { mixColours, move, naturalOrder, plain, readArrangement, runningOrder } from "./arrangement";
import { renumber, shownTitle } from "./covering";
import { daysOfPeriod, firstPeriod, fitting, lastYears, sidesOf } from "./period";

const day = (text: string) => Date.parse(text) / DAY;
const stops = (["night", "silence", "hour", "total"] as TrackId[]).map((track, index) => ({ track, place: index * 10 + 0.5 }));

describe("the running order", () => {
  test("begins with the whole tape and then follows it", () => {
    expect(naturalOrder(stops).slice(0, 4)).toEqual(["total", "night", "silence", "hour"]);
    expect([...naturalOrder(stops)].sort()).toEqual([...trackIds].sort());
  });
  test("keeps what somebody arranged and adds what is new", () => {
    expect(runningOrder(["hour", "night"], stops).slice(0, 2)).toEqual(["hour", "night"]);
    expect(new Set(runningOrder(["hour", "night"], stops)).size).toBe(trackIds.length);
  });
  test("moves one poster and leaves the others in their order", () => {
    expect(move(["night", "hour", "total"], "total", 0)).toEqual(["total", "night", "hour"]);
    expect(move(["night", "hour", "total"], "night", 9)).toEqual(["hour", "total", "night"]);
  });
  test("mixes the colours so that no two neighbours share one", () => {
    let seed = 1;
    const dice = () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    for (let round = 0; round < 20; round += 1) {
      const colours = mixColours(trackIds, dice);
      trackIds.slice(1).forEach((id, index) => {
        expect(colours[id]).not.toBe(colours[trackIds[index]]);
        expect(schemeNames).toContain(colours[id]);
      });
    }
  });
});

describe("what was kept", () => {
  test("comes back as it was", () => {
    const kept = { order: ["hour", "night"] as TrackId[], off: ["emoji"] as TrackId[], colours: { hour: "mint" as const }, format: "square" as const, signed: false };
    expect(readArrangement(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });
  test("is cleaned of whatever does not belong there", () => {
    expect(readArrangement(undefined)).toEqual(plain);
    expect(readArrangement({ order: ["hour", "hour", "nonsense"], off: "all", colours: { hour: "pink", night: "sky" }, format: "a4" })).toEqual({ ...plain, order: ["hour"], colours: { night: "sky" } });
  });
});

describe("while names are covered", () => {
  test("a chat is not called after somebody in it", () => {
    const shown = (title: string, people: string[], names = false) => shownTitle({ title, people }, names);
    // A chat of two is called after the other one, on some phones by a name that nobody has in the messages.
    expect([shown("Quilla", ["Quilla", "Bram"]), shown("My love", ["Quilla", "Bram"]), shown("Quilla", ["Quilla", "Bram"], true)]).toEqual(["", "", "Quilla"]);
    expect([shown("Bakers", ["Quilla", "Bram", "Kees"]), shown("Surprise for Quilla", ["Quilla", "Bram", "Kees"]), shown("quillas trip", ["Quilla", "Bram", "Kees"])]).toEqual(["Bakers", "", ""]);
  });
  test("a nickname stays with its person when the numbers change", () => {
    const nicknames = { 0: "Captain", 2: "Baker" };
    expect(renumber(nicknames, ["Ada", "Ben", "Cleo"], ["Ben", "Cleo", "Ada"])).toEqual({ 2: "Captain", 1: "Baker" });
    // Somebody who is not there any more takes the nickname along.
    expect(renumber(nicknames, ["Ada", "Ben", "Cleo"], ["Ben", "Ada"])).toEqual({ 1: "Captain" });
    expect(renumber(nicknames, ["Ada", "Ben", "Cleo"], ["Ada", "Ben", "Cleo", "Dov"])).toBe(nicknames);
  });
});

describe("the period", () => {
  const all = { first: day("2022-05-10"), last: day("2025-03-20") };
  test("a long chat begins with its last twelve months", () => {
    expect([firstPeriod(all), firstPeriod({ first: 0, last: 300 })]).toEqual(["last", "all"]);
    expect(daysOfPeriod("last", all)).toEqual({ first: day("2024-03-21"), last: day("2025-03-20") });
  });
  test("a year ends where the chat ends", () => {
    expect(daysOfPeriod(2025, all)).toEqual({ first: day("2025-01-01"), last: day("2025-03-20") });
    expect(daysOfPeriod(2022, all)).toEqual({ first: day("2022-05-10"), last: day("2022-12-31") });
  });
  test("two parts: halves, before and after a day, or two years", () => {
    const days = { first: 10, last: 19 };
    expect(sidesOf({ kind: "halves" }, days, days)).toEqual([
      { first: 10, last: 14 },
      { first: 15, last: 19 },
    ]);
    expect(sidesOf({ kind: "cut", day: 12 }, days, days)).toEqual([
      { first: 10, last: 11 },
      { first: 12, last: 19 },
    ]);
    // A cut outside of the period falls back to the halves.
    expect(sidesOf({ kind: "cut", day: 40 }, days, days)?.[1].first).toBe(15);
    expect(sidesOf({ kind: "years", first: 2023, second: 2024 }, days, all)?.map(({ first }) => first)).toEqual([day("2023-01-01"), day("2024-01-01")]);
    expect(sidesOf({ kind: "halves" }, { first: 10, last: 10 }, days)).toBeUndefined();
  });
  test("what was asked for before stays as long as the chat has it", () => {
    const contents = { ...all, years: [[2022, 3], [2023, 9], [2024, 9], [2025, 4]] as [number, number][] };
    const [years, cut] = [{ kind: "years" as const, first: 2023, second: 2024 }, { kind: "cut" as const, day: day("2024-02-29") }];
    expect(fitting({}, contents)).toEqual({ period: "last", compare: { kind: "halves" } });
    expect(fitting({ period: 2024, compare: cut }, contents)).toEqual({ period: 2024, compare: cut });
    expect(fitting({ period: 2024, compare: cut }, contents).compare).toBe(cut);
    // The same chat with its dates read the other way round has only one year, and no such day.
    const short = { first: day("2025-01-02"), last: day("2025-01-12"), years: [[2025, 25]] as [number, number][] };
    expect(fitting({ period: 2024, compare: years }, short)).toEqual({ period: "all", compare: { kind: "halves" } });
    expect(fitting({ period: "last", compare: cut }, short)).toEqual({ period: "all", compare: { kind: "halves" } });
  });
  test("offers the last two years with messages", () => {
    expect(lastYears({ years: [[2020, 5], [2022, 1], [2025, 9]] })).toEqual({ first: 2022, second: 2025 });
    expect(lastYears({ years: [[2025, 9]] })).toBeUndefined();
  });
});
