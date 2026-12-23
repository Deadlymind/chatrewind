import { describe, expect, test } from "vitest";
import { holdsName, namedIn, nameFinder, namesOf } from "./names";

const names = ["Quilla", "Bram Ostrov", "Kees van Zandt", "Will Harrow", "Ada Work", "+49 170 5550142", "민준", "佐藤 花子", "Ania", "Анна", "Mark"];
const people = names.map((name, id) => ({ id, name }));

describe("names in messages", () => {
  const find = nameFinder(people);
  test.each([
    ["Quillas party", ["Quillas=Quilla"]],
    ["bram ostrov said so", ["bram ostrov=Bram Ostrov"]],
    // Everyday words are names only where they are written like one.
    ["I will come, Will", ["Will=Will Harrow"]],
    ["at work with Ada", ["Ada=Ada Work"]],
    ["market, Marks, mark my words", ["Marks=Mark", "mark=Mark"]],
    ["call @491705550142 or +49 170 5550142, not @495705550142", ["491705550142=+49 170 5550142", "+49 170 5550142=+49 170 5550142"]],
    // Endings of other languages, and names that stand in a line without spaces.
    ["z Anią, без Анны", ["Anią=Ania", "Анны=Анна"]],
    ["민준은 좋아", ["민준=민준"]],
    ["昨日花子と会った", ["花子=佐藤 花子"]],
    // An address tells it as well.
    ["https://example.com/in/bramostrov", ["bramostrov=Bram Ostrov"]],
    ["any day at the lake", []],
  ])("%s", (text, found) => {
    expect(find(text).map(([from, to, who]) => `${text.slice(from, to)}=${names[who]}`)).toEqual(found);
  });
});

describe("words and titles that give somebody away", () => {
  test("a name with an ending or cut short is still a name, and better one word too many than a name on a poster", () => {
    const isName = namesOf(names);
    expect(["quillas", "quill", "ostrov", "marks", "анной", "market", "work", "van", "lake"].filter(isName)).toEqual(["quillas", "quill", "ostrov", "marks", "анной", "work"]);
  });
  test("titles", () => {
    expect(["Bakers", "Chat with Quilla", "bram & co", "Trip of 2024", "Bramostrov"].filter((title) => holdsName(title, names))).toEqual(["Chat with Quilla", "bram & co", "Bramostrov"]);
  });
  test("what stands on a poster: whole, cut, inside a nickname, or the end of a number", () => {
    const who = (...texts: string[]) => [...namedIn(texts, people)].map((id) => names[id]);
    expect(who("Member 2", "12 March", "The lake")).toEqual([]);
    expect(who("Bram Ostr…")).toEqual(["Bram Ostrov"]);
    expect(who("Captain Quilla")).toEqual(["Quilla"]);
    expect(who("…5550142")).toEqual(["+49 170 5550142"]);
  });
});
