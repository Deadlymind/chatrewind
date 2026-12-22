// Temporary: looks for the step at which saving all posters can stall. Removed again as soon as it is known.
import { expect, type Page, test } from "@playwright/test";
import { overflow, report, settle, shoot, watch } from "./site";

type Entry = { what: string; at: number; ms?: number; more: string };
type Probed = Window & { probe?: Entry[] };
type Way = { whole?: boolean; figures?: boolean; look?: boolean; notes?: boolean; free?: boolean };

/** Notes every step that saving waits for, with its time. */
const instrument = () => {
  const log: Entry[] = [];
  (window as unknown as Probed).probe = log;
  const note = (what: string, more: string) => {
    const entry: Entry = { what, at: performance.now(), more };
    log.push(entry);
    return () => {
      entry.ms = performance.now() - entry.at;
    };
  };
  const fonts = Object.getPrototypeOf(document.fonts) as FontFaceSet;
  const load = fonts.load;
  fonts.load = function (font: string, text?: string) {
    const done = note("font", `${font} ${text?.length}`);
    const promise = load.call(this, font, text);
    promise.then(done, done);
    return promise;
  };
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (back, ...rest) {
    const done = note("encode", `${this.width}x${this.height}`);
    toBlob.call(
      this,
      (blob) => {
        done();
        back(blob);
      },
      ...rest,
    );
  };
  const read = Blob.prototype.arrayBuffer;
  Blob.prototype.arrayBuffer = function () {
    const done = note("read", String(this.size));
    const promise = read.call(this);
    promise.then(done, done);
    return promise;
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    note("hand over", this.download)();
    click.call(this);
  };
};

const within = <T>(promise: Promise<T>, ms: number): Promise<T | string> => Promise.race([promise, new Promise<string>((resolve) => setTimeout(() => resolve("the page does not answer"), ms))]);

/** What the page shows right now. */
const stateOf = (page: Page) =>
  within(
    page.evaluate(() => {
      const log = (window as unknown as Probed).probe ?? [];
      const text = (query: string) => [...document.querySelectorAll<HTMLElement>(query)].map((one) => one.innerText.replace(/\s+/g, " "));
      const at = (x: number, y: number) => {
        const one = document.elementFromPoint(x, y);
        return `${one?.tagName} ${one?.getAttribute("class")} in ${one?.closest("[class]")?.parentElement?.getAttribute("class")}`;
      };
      return {
        steps: log.slice(-6).map(({ what, more, ms }) => `${what} ${more} ${ms === undefined ? "still open" : Math.round(ms)}`),
        keys: text(".save-all, .save-one"),
        disabled: [...document.querySelectorAll(".save-all, .menu-item.only-phone")].map((one) => one.getAttribute("aria-disabled")),
        messages: text(".k-toast"),
        menu: document.querySelector(".menu")?.matches(":popover-open"),
        under: at(195, 605),
        seen: `${document.visibilityState} ${document.hasFocus()} ${innerWidth}x${innerHeight} ${scrollY}`,
        moving: document.getAnimations().map((one) => (one as CSSAnimation).animationName ?? (one as CSSTransition).transitionProperty),
        loading: [...document.fonts].filter(({ status }) => status === "loading").map(({ family, unicodeRange }) => `${family} ${unicodeRange.slice(0, 60)}`),
      };
    }),
    6000,
  );

async function swipe(page: Page, from: [number, number], to: [number, number]) {
  const client = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await touch("touchStart", ...from);
  for (let step = 1; step <= 8; step += 1) await touch("touchMove", from[0] + ((to[0] - from[0]) * step) / 8, from[1] + ((to[1] - from[1]) * step) / 8);
  await touch("touchEnd", ...to);
  await client.detach();
}

/** The journey of the test that fails, with a record of its last step. */
async function journey(page: Page, name: string, { whole = true, figures = true, look = true, notes = false }: Way) {
  if (notes) await page.addInitScript(instrument);
  const problems = watch(page);
  await page.goto("/editor/");
  await settle(page, 600);
  await shoot(page, `probe-${name}`);
  if (whole) await shoot(page, `probe-${name}`, true);
  await overflow(page);
  const poster = await page.locator(".stage").boundingBox();
  if (!poster) throw new Error("no poster");
  const middle: [number, number] = [poster.x + poster.width / 2, poster.y + poster.height / 2];
  await swipe(page, middle, [middle[0] - 120, middle[1]]);
  await expect(page.locator(".order li[aria-current]")).toHaveAttribute("data-track", "week");
  const box = await page.getByRole("slider", { name: "Position on the tape" }).boundingBox();
  if (!box) throw new Error("no tape");
  await swipe(page, [250, box.y + 60], [90, box.y + 64]);
  await expect(page.locator(".order li[aria-current]")).not.toHaveAttribute("data-track", "week");
  if (figures) {
    await page.getByRole("button", { name: "Figures", exact: true }).click();
    await expect(page.locator(".figures")).toBeVisible();
    await shoot(page, `probe-${name}`, whole);
  }
  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search in the messages" }).fill("sandwiches");
  await expect(page.locator("mark").first()).toBeVisible();
  await shoot(page, `probe-${name}`, whole);

  await page.getByRole("button", { name: "Square" }).click();
  const save = page.getByRole("button", { name: "Save this poster" });
  await expect(save).toBeInViewport();
  const [one] = await Promise.all([page.waitForEvent("download"), save.click()]);
  await one.path();
  await page.locator(".k-toast").last().boundingBox();
  await page.waitForTimeout(400);
  await shoot(page, `probe-${name}`);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "More ways to save" }).click();
  await shoot(page, `probe-${name}`);

  const begun = Date.now();
  const record: Record<string, unknown> = { before: await stateOf(page) };
  const since = () => `${Date.now() - begun} ms`;
  await Promise.all([
    page.waitForEvent("download", { timeout: 22_000 }).then(
      (download) => {
        record.download = `${download.suggestedFilename()} after ${since()}`;
      },
      () => {
        record.download = "none";
      },
    ),
    (async () => {
      record.press = await page
        .locator(".menu")
        .getByRole("button", { name: "Save all as ZIP" })
        .click({ timeout: 14_000 })
        .then(
          () => `after ${since()}`,
          (error: Error) => error.message.slice(0, 2500),
        );
      if (!look) return;
      record.drawing = await expect(page.getByRole("button", { name: /^Drawing \d+ of 12$/ }))
        .toBeInViewport()
        .then(
          () => `seen after ${since()}`,
          (error: Error) => error.message.slice(0, 900),
        );
    })(),
  ]);
  if (record.download === "none") {
    record.after = await stateOf(page);
    await shoot(page, `probe-${name}-stalled`);
    await page.waitForTimeout(4000);
    record.later = await stateOf(page);
  }
  report(`probe-${name}`, { ...record, problems });
}

const ways: Record<string, Way> = { exact: {}, "with notes": { notes: true }, "not looking": { look: false }, "no whole pictures": { whole: false }, "no figures": { figures: false }, "without a limit": { free: true } };

test.describe("probe on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const copy of [1, 2]) for (const [name, way] of Object.entries(ways).filter(([, { free }]) => !free)) test(`probe ${name} ${copy}`, ({ page }) => journey(page, `${name.replaceAll(" ", "-")}-${copy}`, way));
});

test.describe("probe on a phone, no limit", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, actionTimeout: 0 });
  for (const copy of [1, 2]) test(`probe without a limit ${copy}`, ({ page }) => journey(page, `without-a-limit-${copy}`, {}));
});
