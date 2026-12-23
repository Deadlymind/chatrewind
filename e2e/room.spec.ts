// The room on the page: the header stays in one row, the poster takes the height there is, and
// the reels of the tape cut no name of a month in two.
import { expect, type Page, test } from "@playwright/test";
import { cutNames, headerFaults, posterRoom } from "./measures";
import { overflow, settle, shoot, watch } from "./site";

const inLanguage = async (page: Page, route: string, language: string) => {
  await page.goto(`${route}?lang=${language}`);
  await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
};

const widths = [320, 340, 360, 390, 480, 760, 901, 980, 981, 1009, 1100, 1240, 1241, 1400, 1440];
for (const language of ["en", "de", "fr", "ru", "vi", "ar"])
  test(`the header stays in one row in “${language}”`, async ({ page }) => {
    await inLanguage(page, "/editor/", language);
    await settle(page);
    const found: string[] = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(80);
      for (const fault of [...(await page.evaluate(headerFaults)), ...(await overflow(page))]) found.push(`${width}: ${fault}`);
    }
    expect(found).toEqual([]);
  });

test("where the names of the pages have no room they stand in the menu, with the way to the classic design", async ({ page }) => {
  const problems = watch(page);
  // German has longer names than English and folds them away earlier.
  await inLanguage(page, "/editor/", "de");
  await settle(page);
  for (const [width, height] of [[1200, 800], [900, 700], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await page.locator(".top-more").click();
    const menu = page.locator("#menu");
    // Home, the four pages and the other design.
    await expect(menu.getByRole("link")).toHaveCount(6);
    await expect(menu.getByRole("link").last()).toHaveText("Klassisches Design");
    for (const link of await menu.getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 });
    expect((await menu.boundingBox())?.width, `menu at ${width}`).toBeLessThanOrEqual(width < 981 ? width : 400);
    await shoot(page, `app-menu-${width}`);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
  expect(problems).toEqual([]);
});

test("the poster takes the height of a window that is taller than wide", async ({ page }) => {
  for (const [width, height] of [[1279, 1290], [1100, 1300], [1024, 1366], [1000, 1000]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/editor/");
    await settle(page, 700);
    const { poster, idle } = await page.evaluate(posterRoom);
    await shoot(page, `app-editor-${width}x${height}`);
    expect(poster, `poster at ${width}×${height}`).toBeGreaterThan(0.5);
    expect(idle, `nothing above it at ${width}×${height}`).toBeLessThan(0.1);
  }
});

test("the front page shows a large poster beside its words in every window of medium size", async ({ page }) => {
  for (const [width, height] of [[960, 950], [900, 800], [820, 1000], [700, 700]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page, 1500);
    const { poster } = await page.evaluate(posterRoom);
    await shoot(page, `app-home-${width}x${height}`);
    expect(poster, `poster at ${width}×${height}`).toBeGreaterThan(0.45);
    expect(await overflow(page), `${width}×${height}`).toEqual([]);
  }
});

test("a name of a month that runs under a reel goes as a whole", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/editor/");
    await settle(page, 500);
    const tape = page.getByRole("slider", { name: "Position on the tape" });
    await tape.focus();
    const found = new Set<string>();
    let seen = 0;
    // Half a year back, week by week.
    for (let week = 0; week < 26; week += 1) {
      for (const cut of await page.evaluate(cutNames)) found.add(cut);
      seen = Math.max(seen, await page.locator(".strip > .strip-month").evaluateAll((names) => names.filter((name) => getComputedStyle(name).opacity === "1" && name.getBoundingClientRect().left > 0 && name.getBoundingClientRect().right < innerWidth).length));
      await page.keyboard.press("Shift+ArrowLeft");
      await page.waitForTimeout(300);
    }
    expect([...found], `cut at ${width}`).toEqual([]);
    // They are not simply all gone.
    expect(seen, `months at ${width}`).toBeGreaterThan(width < 500 ? 1 : 3);
  }
});
