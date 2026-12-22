// Temporary: looks for the step at which saving all posters can stall. Removed again as soon as it is known.
import { expect, type Page, test } from "@playwright/test";
import { report, settle, shoot, sizes } from "./site";

type Entry = { what: string; at: number; ms?: number; more: string };
type Probed = Window & { probe: Entry[] };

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
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) log.push({ what: "busy", at: entry.startTime, ms: entry.duration, more: "" });
  }).observe({ type: "longtask" });
};

const within = <T>(promise: Promise<T>, ms: number): Promise<T | string> => Promise.race([promise, new Promise<string>((resolve) => setTimeout(() => resolve("the page does not answer"), ms))]);

/** Saves all posters through the menu of the phone and tells how long each kind of step took. */
async function round(page: Page, copy: string, number: number) {
  const begun = Date.now();
  await page.evaluate(() => {
    (window as unknown as Probed).probe.length = 0;
  });
  await page.getByRole("button", { name: "More ways to save" }).click();
  await shoot(page, `probe-${copy}`);
  let pressed = "not yet";
  const [name] = await Promise.all([
    page.waitForEvent("download", { timeout: 28_000 }).then(
      (download) => download.suggestedFilename(),
      () => "none",
    ),
    page
      .locator(".menu")
      .getByRole("button", { name: "Save all as ZIP" })
      .click({ timeout: 27_000 })
      .then(
        () => {
          pressed = `after ${Date.now() - begun} ms`;
        },
        (error: Error) => {
          pressed = error.message.slice(0, 1800);
        },
      ),
  ]);
  const state = await within(
    page.evaluate(() => {
      const log = (window as unknown as Probed).probe;
      const kinds: Record<string, string> = {};
      for (const kind of ["font", "encode", "read", "busy"]) {
        const times = log.filter(({ what, ms }) => what === kind && ms !== undefined).map(({ ms }) => ms as number);
        kinds[kind] = `${times.length} times, ${Math.round(times.reduce((sum, ms) => sum + ms, 0))} ms, longest ${Math.round(Math.max(0, ...times))}`;
      }
      const text = (query: string) => [...document.querySelectorAll<HTMLElement>(query)].map((one) => one.innerText.replace(/\s+/g, " "));
      return {
        kinds,
        open: log.filter(({ ms }) => ms === undefined).map(({ what, at, more }) => `${what} ${more} for ${Math.round(performance.now() - at)} ms`),
        keys: text(".save-all, .save-one"),
        messages: text(".k-toast"),
        menu: document.querySelector(".menu")?.matches(":popover-open"),
        seen: `${document.visibilityState} ${document.hasFocus()}`,
        loading: [...document.fonts].filter(({ status }) => status === "loading").map(({ family, unicodeRange }) => `${family} ${unicodeRange.slice(0, 60)}`),
      };
    }),
    6000,
  );
  return { number, name, total: Date.now() - begun, pressed, state };
}

test.describe("probe on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  async function swipe(page: Page, from: [number, number], to: [number, number]) {
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await touch("touchStart", ...from);
    for (let step = 1; step <= 8; step += 1) await touch("touchMove", from[0] + ((to[0] - from[0]) * step) / 8, from[1] + ((to[1] - from[1]) * step) / 8);
    await touch("touchEnd", ...to);
    await client.detach();
  }

  for (let copy = 0; copy < 16; copy += 1) {
    // The last four play a phone that is six times slower.
    const slow = copy >= 12;
    test(`probe ${copy}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.addInitScript(instrument);
      await page.goto("/editor/");
      await settle(page, 600);
      const poster = await page.locator(".stage").boundingBox();
      if (!poster) throw new Error("no poster");
      const middle: [number, number] = [poster.x + poster.width / 2, poster.y + poster.height / 2];
      await swipe(page, middle, [middle[0] - 120, middle[1]]);
      await expect(page.locator(".order li[aria-current]")).toHaveAttribute("data-track", "week");
      const box = await page.getByRole("slider", { name: "Position on the tape" }).boundingBox();
      if (!box) throw new Error("no tape");
      await swipe(page, [250, box.y + 60], [90, box.y + 64]);
      await page.getByRole("button", { name: "Messages", exact: true }).click();
      await page.getByRole("searchbox", { name: "Search in the messages" }).fill("sandwiches");
      await expect(page.locator("mark").first()).toBeVisible();
      await page.getByRole("button", { name: "Square" }).click();
      const one = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save this poster" }).click();
      await (await one).path();
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(page.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");
      if (slow) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 6 });
      const rounds = [];
      for (let number = 1; number <= (slow ? 2 : 6); number += 1) {
        const result = await round(page, String(copy), number);
        rounds.push(result);
        if (result.name === "none") break;
      }
      report(`probe-${copy}${slow ? "-slow" : ""}`, rounds);
    });
  }
});

test("probe of the covered key", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await page.goto("/editor/");
  await settle(page, 800);
  report(
    "probe-key",
    await page.evaluate(() => {
      const box = (query: string) => {
        const { top, bottom, left, width } = (document.querySelector(query) as Element).getBoundingClientRect();
        return { top, bottom, left, width };
      };
      const [key, frame, save] = [".figures-keys .key", ".figures", ".save"].map(box);
      const x = key.left + key.width * 0.15;
      const y = key.top + (key.bottom - key.top) * 0.2;
      const at = (height: number) => `${height}: ${document.elementFromPoint(x, height)?.className}`;
      return { key, frame, save, hits: [y - 1, y - 0.5, y, frame.bottom - 1.05, frame.bottom - 0.95, frame.bottom - 0.05].map(at) };
    }),
  );
});
