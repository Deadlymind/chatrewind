// Measures in the browser, with the real fonts, that nothing on a poster runs over the edge of its
// paper: on the screen, and in the pictures that are saved. A figure that lost its last digit
// would be a wrong figure.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { compare, daysOf, find, halvesOf } from "../src/engine/findings";
import { openFiles } from "../src/engine/open";
import { draw, formats, type Look, trackIds } from "../src/posters/scenes";
import { tracks } from "../src/posters/tracks";
import { sampleFile } from "../src/sample-file";
import { longWords, swollen } from "./extremes";
import { settle, shoot } from "./site";

/** The large figures keep clear of the edge; small words may stand closer to it. */
const [far, near] = [40, 14];

/** Every text on the posters of this page that comes too close to the edge, as the browser has drawn it. */
const overTheEdge = (page: Page): Promise<string[]> =>
  page.evaluate(
    ([far, near]) =>
      [...document.querySelectorAll<SVGTextElement>("svg.poster text")].flatMap((text) => {
        const { x, width } = text.getBBox();
        const paper = text.ownerSVGElement?.viewBox.baseVal.width ?? 0;
        const gap = text.classList.contains("p-figure") ? far : near;
        return x < gap || x + width > paper - gap ? [`${text.textContent}: ${Math.round(x)} to ${Math.round(x + width)}`] : [];
      }),
    [far, near],
  );

type Painted = { text: string; left: number; right: number; figure: boolean };
/** Listens in while posters are painted into files. */
const listen = (page: Page) =>
  page.addInitScript(() => {
    const painted: Painted[] = [];
    Object.assign(window, { painted });
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, most) {
      if (this.canvas.width === 1080) {
        const width = Math.min(this.measureText(text).width, most ?? Number.POSITIVE_INFINITY);
        const at = this.getTransform().e + x;
        const left = this.textAlign === "center" ? at - width / 2 : (this.textAlign === "end") === (this.direction === "rtl") ? at : at - width;
        painted.push({ text, left, right: left + width, figure: /dela/i.test(this.font) });
      }
      if (most === undefined) fill.call(this, text, x, y);
      else fill.call(this, text, x, y, most);
    };
  });
const paintedOver = async (page: Page): Promise<{ count: number; over: string[] }> => {
  const painted = await page.evaluate(() => (window as unknown as { painted: Painted[] }).painted.splice(0));
  return { count: painted.length, over: painted.filter(({ left, right, figure }) => left < (figure ? far : near) || right > 1080 - (figure ? far : near)).map(({ text, left, right }) => `${text}: ${Math.round(left)} to ${Math.round(right)}`) };
};

/** Four months of two people whose names and words do not fit into a line. */
function longChat({ names, words }: { names: readonly string[]; words: readonly string[] }) {
  const lines: string[] = [];
  for (let at = 0; at < 118; at += 1) {
    if (at > 40 && at < 64) continue;
    for (let index = 0; index < 7 + (at % 4); index += 1) {
      const when = new Date(Date.UTC(2025, 0, 2, 8 + ((index * 5 + at) % 16), index * 7) + at * 86_400_000).toISOString();
      lines.push(`[${when.slice(0, 10)}, ${when.slice(11, 19)}] ${names[(index * 3 + at) % 5 < 3 ? 0 : 1]}: ${index % 3 ? words[when.charCodeAt(6) % words.length] : `ok ${index} 😂`}`);
    }
  }
  return { name: "WhatsApp Chat with Long.txt", mimeType: "text/plain", buffer: Buffer.from(lines.join("\n")) };
}

for (const [language, long] of Object.entries(longWords)) {
  test(`nothing is cut on the posters of a chat in “${language}”`, async ({ page }) => {
    await listen(page);
    await page.goto(`/?lang=${language}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
    await settle(page, 1200);
    expect(await page.locator(".hero svg.poster").count()).toBeGreaterThan(8);
    expect(await overTheEdge(page), "front page").toEqual([]);

    await page.goto(`/editor/?lang=${language}`);
    await settle(page, 600);
    const waiting = page.waitForEvent("filechooser");
    await page.locator(".label-open").click();
    await (await waiting).setFiles(longChat(long));
    await expect(page.locator(".label-facts")).toContainText(/2(?!\d)/);
    for (const which of [0, 1]) await page.locator(".switches .switch").nth(which).click();
    await expect(page.locator("h1")).toHaveText("Long");
    await expect(page.locator('.rise[data-track="words"]')).toHaveCount(1);
    await expect(page.locator('.rise[data-track="words"]')).toContainText(new RegExp(long.words.map((word) => word.slice(0, 8)).join("|"), "i"));
    for (const format of [0, 1, 2]) {
      await page.locator(".formats button").nth(format).click();
      await page.waitForTimeout(700);
      expect(await overTheEdge(page), ["story", "portrait", "square"][format]).toEqual([]);
    }
    await page.locator('.order li[data-track="words"] .order-go').click();
    await page.waitForTimeout(1300);
    await shoot(page, `app-long-words-${language}`);
    await paintedOver(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator(".save-all").click()]);
    await download.path();
    const { count, over } = await paintedOver(page);
    expect(count).toBeGreaterThan(60);
    expect(over, "in the saved pictures").toEqual([]);
  });
}

test("the saved picture has a clean margin beside its figure", async ({ page }) => {
  await page.goto("/editor/");
  await settle(page, 600);
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("ControlOrMeta+s")]);
  const data = readFileSync(await download.path()).toString("base64");
  // "3,594" stands between these lines. Left and right of it there is nothing but red.
  const colours = await page.evaluate(async (picture) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
    context.drawImage(bitmap, 0, 0);
    const colours = (x: number, width: number) => {
      const { data: pixels } = context.getImageData(x, 150, width, 280);
      const found = new Set<string>();
      for (let at = 0; at < pixels.length; at += 4) found.add([...pixels.slice(at, at + 3)].join(" "));
      return found.size;
    };
    return { left: colours(0, 40), right: colours(1040, 40), between: colours(300, 400) };
  }, data);
  expect([colours.left, colours.right]).toEqual([1, 1]);
  expect(colours.between).toBeGreaterThan(1);
});

test("figures of eight digits fit as well", async ({ page }) => {
  const opened = await openFiles([sampleFile()], { order: "dmy" });
  if (!("chat" in opened)) throw new Error("the sample is one chat");
  const club = swollen({ ...find(opened.chat), parts: compare(opened.chat, halvesOf(daysOf(opened.chat))) }, longWords.de.words);
  const look: Look = { format: "portrait", names: true, words: true, dates: true, nicknames: {}, signed: true, rtl: false };
  // Of a single month, the words that follow stand on the poster with their counts.
  const month: typeof club = { ...club, words: { ...club.words, spans: club.words.spans.slice(0, 1) } };
  const texts = (Object.keys(formats) as Look["format"][]).flatMap((format) =>
    [...trackIds.map((id) => [id, club] as const), ["words", month] as const].flatMap(([id, figures]) => draw(id, figures, { ...look, format }, tracks[id].colour).shapes.flatMap((shape) => (shape.s === "text" && shape.face !== "emoji" ? [{ ...shape, on: `${id} ${format}` }] : []))),
  );
  await page.goto("/");
  await settle(page);
  const over = await page.evaluate(
    async ({ texts, far, near }) => {
      const style = getComputedStyle(document.documentElement);
      const context = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
      const family = (face: string) => style.getPropertyValue(face === "text" ? "--font-suse" : "--font-dela").split(",")[0];
      await Promise.all(["600 40px ", "700 40px ", "500 40px "].map((font) => document.fonts.load(font + family("text"), "09az")).concat(document.fonts.load(`400 40px ${family("figure")}`, "09az")));
      return texts.flatMap(({ text, x, size, face, weight, anchor, on }) => {
        context.font = `${face === "text" ? weight : 400} ${size}px ${family(face)}`;
        const { width } = context.measureText(text);
        const left = anchor === "start" ? x : anchor === "middle" ? x - width / 2 : x - width;
        const gap = face === "figure" ? far : near;
        return left < gap || left + width > 1080 - gap ? [`${on}: ${text}, ${Math.round(left)} to ${Math.round(left + width)}`] : [];
      });
    },
    { texts, far, near },
  );
  expect(texts.map(({ text }) => text)).toContain("15,529,674");
  expect(over).toEqual([]);
});
