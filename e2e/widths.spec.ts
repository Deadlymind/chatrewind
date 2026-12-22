// Asks the real fonts how wide their letters are. The posters are laid out in the build, where
// there is no browser to ask, so src/posters/widths.ts holds a copy. This test says when it is stale.
import { expect, test } from "@playwright/test";
import { widths } from "../src/posters/widths";
import { report, settle } from "./site";

const between = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => String.fromCodePoint(first + index)).join("");
// ASCII, the accented letters of western and central Europe, and the signs of good typesetting.
const letters = between(0x20, 0x7e) + between(0xa1, 0xac) + between(0xae, 0x17e) + "–—‘’‚“”„…•−×€‰";

test("the tables of letter widths match the fonts", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const found = await page.evaluate(async (all) => {
    const style = getComputedStyle(document.documentElement);
    const context = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    const measure = async (name: string, weight: number) => {
      // Only the font itself: the fallback after it exists on some systems only, and one missing face fails the whole list.
      const font = `${weight} 1000px ${style.getPropertyValue(name).split(",")[0]}`;
      await document.fonts.load(font, all);
      context.font = font;
      return Object.fromEntries([...all].map((letter) => [letter, Math.round(context.measureText(letter).width)]));
    };
    return { display: await measure("--font-dela", 400), text: await measure("--font-suse", 600), textBold: await measure("--font-suse", 700) };
  }, letters);
  report("widths", found);
  const wrong = Object.entries(found).flatMap(([face, list]) =>
    Object.entries(list)
      .filter(([letter, width]) => Math.abs(width - (widths[face as keyof typeof widths][letter] ?? 0)) > 4)
      .map(([letter, width]) => `${face} ${letter}: ${width}`),
  );
  expect(wrong).toEqual([]);
});
