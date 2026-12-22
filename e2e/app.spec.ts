// The journeys through ChatRewind: winding the tape, arranging and saving posters, opening
// chats, keeping names out, searching, and all of it on a phone and with the keyboard alone.
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type Download, expect, type Page, test } from "@playwright/test";
import { listZip } from "../src/engine/zip";
import { overflow, report, settle, shoot, sizes, watch } from "./site";

const day = 86_400_000;
const people = ["Quentin", "Rosalind", "Tobias"];
const talk = ["The surprise is on Friday", "Who brings the cake", "Balloons are ordered 🎈", "He must not see this", "https://bakery.example/cake", "Photo of the cake", "Friday it is 😂", "The cake is a lie"];

type ChatFile = { name: string; mimeType: string; buffer: Buffer };
/** A chat of three people as an Android phone writes it. The title of the file is a secret as well. */
function chatOf(days: number, each = 6, from = Date.UTC(2025, 0, 6)): ChatFile {
  const lines: string[] = [];
  for (let at = 0; at < days; at += 1) {
    if (at > 20 && at < 29) continue;
    for (let index = 0; index < each + (at % 5); index += 1) {
      const when = new Date(from + at * day + (8 + ((index * 5 + at) % 15)) * 3_600_000 + index * 60_000);
      const stamp = `${when.getUTCDate()}/${when.getUTCMonth() + 1}/${when.getUTCFullYear()}, ${String(when.getUTCHours()).padStart(2, "0")}:${String(when.getUTCMinutes()).padStart(2, "0")}`;
      lines.push(`${stamp} - ${people[(index + at) % 7 < 4 ? 0 : (index * at) % 3]}: ${talk[(index + 3 * at) % talk.length]}`);
    }
  }
  return { name: "WhatsApp Chat with Surprise for Quentin.txt", mimeType: "text/plain", buffer: Buffer.from(lines.join("\n")) };
}

const tape = (page: Page) => page.getByRole("slider", { name: "Position on the tape" });
const row = (page: Page, track: string) => page.locator(`.order li[data-track="${track}"]`);
const current = (page: Page) => page.locator(".order li[aria-current]");
const bytes = async (download: Download) => readFileSync(await download.path());
async function saved(page: Page, act: () => Promise<unknown>): Promise<{ name: string; data: Buffer }> {
  const coming = page.waitForEvent("download").catch(async ({ message }: Error) => {
    throw new Error(`${message}\nThe page says: ${(await page.locator(".save-keys, .k-toast").allInnerTexts()).join(" | ")}`);
  });
  const [download] = await Promise.all([coming, act()]);
  return { name: download.suggestedFilename(), data: await bytes(download) };
}
async function openChat(page: Page, file: ChatFile, button = "Open a chat") {
  const waiting = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).first().click();
  await (await waiting).setFiles(file);
}
const serious = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.filter((found) => found.impact === "serious" || found.impact === "critical").map((found) => `${found.id}: ${found.nodes.slice(0, 3).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? ""}`).join(" | ")}`);
};

test.describe("the front page", () => {
  test("the tape is dragged, stops at a good part and gives its poster away", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page, 1500);
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /^13 September 2025\. The busiest hour: 14:00/);
    const box = await tape(page).boundingBox();
    if (!box) throw new Error("no tape");
    const [x, y] = [box.x + box.width * 0.6, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Three weeks to the left are three weeks on.
    await page.mouse.move(x - 120, y, { steps: 6 });
    await page.mouse.move(x - 258, y, { steps: 10 });
    await page.waitForTimeout(200);
    await page.mouse.up();
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /The loudest day/);
    await expect(page.locator('.rise[data-track="day"]')).toBeVisible();
    await page.waitForTimeout(400);
    const { name, data } = await saved(page, () => page.getByRole("button", { name: "Save this poster" }).click());
    expect(name).toBe("The loudest day.png");
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1080, 1350]);
    expect(problems).toEqual([]);
  });

  test("behind the last good part comes the first one again", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    await tape(page).focus();
    await page.keyboard.press("End");
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /The whole tape/);
    await page.getByRole("button", { name: "Next good part" }).click();
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /(?:January|February|March) 2025/);
    await page.getByRole("button", { name: "Previous good part" }).click();
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /The whole tape/);
  });

  test("the workspace begins where the tape was left", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    await page.getByRole("button", { name: "Next good part" }).click();
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /The word of the month/);
    await page.getByRole("link", { name: "Try it with this hiking club" }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(current(page)).toHaveAttribute("data-track", "words");
  });

  test("a chat that is opened here is on the tape in the workspace", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page);
    await openChat(page, chatOf(60), "Open your chat");
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    expect(problems).toEqual([]);
  });

  test("the masks come off and go back on", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const count = page.locator(".masks-count");
    await expect(count).toHaveText("No name and no word can be read");
    await page.getByRole("button", { name: "Uncover the names" }).click();
    await expect(count).toHaveText("Can be read: 6 names");
    await page.getByRole("button", { name: "Uncover the words" }).click();
    await expect(count).toHaveText("Can be read: 6 names and 12 words");
    await page.locator(".masks").scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shoot(page, "app-home-masks-off");
    await page.getByRole("button", { name: "Cover the names" }).click();
    await page.getByRole("button", { name: "Cover the words" }).click();
    await expect(count).toHaveText("No name and no word can be read");
  });

  test("the ring is cut elsewhere and the cut goes along into the workspace", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const ring = page.getByRole("slider", { name: "Where the period is cut" });
    await ring.focus();
    for (let index = 0; index < 3; index += 1) await page.keyboard.press("PageUp");
    await expect(ring).toHaveAttribute("aria-valuetext", "1 October 2025");
    await expect(page.locator(".ring-side.second")).toContainText("1 October to 31 December");
    // The figures that need the messages themselves come from the worker.
    await expect(page.locator(".ring-side.second dd").nth(4)).not.toHaveText("…");
    // A single day has too few answers. That is said, and does not look as if it were still being counted.
    await page.keyboard.press("End");
    await expect(ring).toHaveAttribute("aria-valuetext", "31 December 2025");
    await expect(page.locator(".ring-side.second dd").filter({ hasText: "…" })).toHaveCount(0);
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await expect(ring).toHaveAttribute("aria-valuetext", "2 October 2025");
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("link", { name: "Put this comparison on a poster" }).click();
    await expect(current(page)).toHaveAttribute("data-track", "versus");
    await expect(page.getByLabel("The second part begins on")).toHaveValue("2025-10-01");
  });
});

test.describe("the workspace", () => {
  test("posters are arranged, undone and saved, and the arrangement is still there tomorrow", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page, 600);
    await expect(current(page)).toHaveAttribute("data-track", "total");
    await shoot(page, "app-start");
    const order = () => page.locator(".order li").evaluateAll((rows) => rows.map((one) => one.getAttribute("data-track")));
    const before = await order();

    await row(page, "night").getByRole("button", { name: /drag it or use the arrow keys/ }).focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(order).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(order).toEqual(before);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect.poll(order).toEqual([before[0], before[2], before[1], ...before.slice(3)]);

    // A poster that is left out is no longer on the tape.
    await expect(page.locator('.rise[data-track="emoji"]')).toHaveCount(1);
    await row(page, "emoji").getByRole("checkbox").uncheck();
    await expect(page.locator('.rise[data-track="emoji"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator('.rise[data-track="emoji"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Redo" }).click();
    // With nothing left to redo the key says so, and the keyboard keeps its place.
    await expect(page.getByRole("button", { name: "Redo" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: "Redo" })).toBeFocused();

    await row(page, "silence").getByRole("button", { name: /The longest silence/ }).first().click();
    await expect(current(page)).toHaveAttribute("data-track", "silence");
    await page.getByRole("button", { name: "Mint", exact: true }).click();
    await page.getByRole("button", { name: "Square" }).click();
    await page.waitForTimeout(1200);
    await shoot(page, "app-silence-square");
    const { name, data } = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
    expect(name).toBe("The longest silence.png");
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1080, 1080]);
    await page.waitForTimeout(400);
    await shoot(page, "app-saved");

    await page.waitForTimeout(1200);
    await page.reload();
    await settle(page);
    await expect.poll(order).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await expect(row(page, "emoji").getByRole("checkbox")).not.toBeChecked();
    await expect(page.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
    expect(problems).toEqual([]);
  });

  test("the search for commands works on the poster that is on the tape now", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page, 600);
    // A key stands in the list before there is something for it to do.
    await page.locator("body").press("?");
    const keys = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(keys.getByText("Undo", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(keys).toBeHidden();
    await page.locator("body").press("ArrowRight");
    await expect(current(page)).toHaveAttribute("data-track", "week");
    const run = async (words: string) => {
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("dialog", { name: "Commands" }).getByRole("combobox").fill(words);
      await page.keyboard.press("Enter");
    };
    const { name } = await saved(page, () => run("Save this poster"));
    expect(name).toBe("The usual hour.png");
    await page.getByRole("button", { name: "Square" }).click();
    await run("Undo");
    await expect(page.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a poster is saved even when the browser puts off packing it", async ({ page }) => {
    // Chrome waits until the page has nothing else to do, which can take seconds.
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.toBlob = () => undefined;
    });
    await page.goto("/editor/");
    await settle(page, 600);
    const { name, data } = await saved(page, () => page.getByRole("button", { name: "Save this poster" }).click());
    expect([name, data.readUInt32BE(16), data.readUInt32BE(20), data.subarray(-8, -4).toString("latin1")]).toEqual(["The whole tape.png", 1080, 1350, "IEND"]);
  });

  test("all posters are saved as one ZIP, numbered in their order", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "Story" }).click();
    const wanted = await page.locator(".order-on:checked").count();
    const { name, data } = await saved(page, () => page.getByRole("button", { name: "Save all as ZIP" }).click());
    expect(name).toBe("Posters.zip");
    const parts = (await listZip(new Blob([new Uint8Array(data)]))) ?? [];
    expect(parts).toHaveLength(wanted);
    expect(parts[0].name).toBe("01 The whole tape.png");
    // Every picture is a PNG of the chosen size.
    for (const part of parts) {
      const at = part.at + 30 + Buffer.byteLength(part.name);
      expect([data.readUInt32BE(at + 16), data.readUInt32BE(at + 20)]).toEqual([1080, 1920]);
    }
    report("zip", parts.map(({ name: file, size }) => `${file}: ${size}`));
  });

  test("a row is dragged to another place", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const grip = row(page, "week").getByRole("button", { name: /drag it/ });
    const [from, to] = [await grip.boundingBox(), await row(page, "total").boundingBox()];
    if (!from || !to) throw new Error("no rows");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 60, to.y + 6, { steps: 8 });
    await shoot(page, "app-dragging-a-row");
    await page.mouse.up();
    await expect(page.locator(".order li").first()).toHaveAttribute("data-track", "week");
    await page.getByRole("button", { name: "Tape order" }).click();
    await expect(page.locator(".order li").first()).toHaveAttribute("data-track", "total");
  });

  test("names stay covered until somebody uncovers them", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    await openChat(page, chatOf(90));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    const stage = page.locator(".deck-stage");
    const check = page.locator(".save-check");
    await expect(check).toHaveText("No name and no word can be read");
    for (const name of people) await expect(stage).not.toContainText(name);
    await expect(page.locator(".figures")).not.toContainText("Rosalind");
    const all = await saved(page, () => page.getByRole("button", { name: "Save all as ZIP" }).click());
    expect(all.name).toBe("Posters.zip");
    await shoot(page, "app-own-chat");

    await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
    await page.getByRole("button", { name: "Write nicknames" }).click();
    const dialog = page.getByRole("dialog", { name: "Nicknames for the posters" });
    await dialog.getByLabel("Quentin").fill("The birthday child");
    await shoot(page, "app-nicknames");
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Write nicknames" })).toBeFocused();
    await expect(stage).toContainText("The birthday child");
    await expect(stage).not.toContainText("Quentin");

    await page.getByRole("switch", { name: "Names" }).click();
    await expect(stage).toContainText("Quentin");
    await expect(check).toHaveText("Can be read: 3 names");
    await page.getByRole("switch", { name: "Words" }).click();
    await expect(check).toHaveText(/^Can be read: 3 names and [1-9]\d* words?$/);
    // The words that are said most stand beside the poster, now that they may be seen.
    await row(page, "words").getByRole("button", { name: /The word of the month/ }).first().click();
    await expect(page.locator(".figures")).toContainText(/Most used words.*cake/);
    await page.waitForTimeout(1200);
    await shoot(page, "app-words");
    const named = await saved(page, () => page.getByRole("button", { name: "Save all as ZIP" }).click());
    expect(named.name).toBe("Surprise for Quentin.zip");
    expect(problems).toEqual([]);
  });

  test("a chat is kept only when somebody asks for it", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const title = page.getByRole("heading", { level: 1 });
    const club = await title.textContent();
    await openChat(page, chatOf(40));
    await expect(title).toHaveText("Surprise for Quentin");
    await page.waitForTimeout(1000);
    await page.reload();
    await settle(page);
    await expect(title).toHaveText(club ?? "");

    await openChat(page, chatOf(40));
    await expect(title).toHaveText("Surprise for Quentin");
    // What was arranged comes back together with the chat.
    await page.getByRole("button", { name: "Square" }).click();
    await page.getByRole("button", { name: "About this chat" }).click();
    await shoot(page, "app-about-the-chat");
    await page.getByRole("checkbox", { name: /Keep this chat on this device/ }).check();
    await page.keyboard.press("Escape");
    // A file that is no chat takes nothing away.
    await openChat(page, { name: "poem.txt", mimeType: "text/plain", buffer: Buffer.from("Roses are red") });
    await expect(page.locator(".note.bad")).toBeVisible();
    await page.waitForTimeout(1200);
    await page.reload();
    await expect(title).toHaveText("Surprise for Quentin");
    await expect(page.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(1200);
    await page.goto("/privacy/");
    await expect(page.getByText("A chat is kept on this device.")).toBeVisible();
    await page.goto("/editor/");
    await expect(title).toHaveText("Surprise for Quentin");
    await expect(page.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "About this chat" }).click();
    await page.getByRole("button", { name: "Take the chat out" }).click();
    await expect(title).toHaveText(club ?? "");
    await page.reload();
    await settle(page);
    await expect(title).toHaveText(club ?? "");
  });

  test("two tabs keep two chats, the next visit offers both, and the privacy page clears both", async ({ page, context }) => {
    const title = (one: Page) => one.getByRole("heading", { level: 1 });
    const other = await context.newPage();
    for (const [one, file] of [[page, chatOf(40)], [other, { ...chatOf(30), name: "WhatsApp Chat with Bakers.txt" }]] as const) {
      await one.goto("/editor/");
      await settle(one, 1200);
      await openChat(one, file);
    }
    await expect(title(page)).toHaveText("Surprise for Quentin");
    await expect(title(other)).toHaveText("Bakers");
    for (const one of [page, other]) {
      await one.bringToFront();
      await one.getByRole("button", { name: "About this chat" }).click();
      await one.getByRole("checkbox", { name: /Keep this chat on this device/ }).check();
      await one.waitForTimeout(1200);
    }
    await other.close();
    await page.reload();
    await expect(title(page)).toHaveText("Bakers");
    await page.getByRole("button", { name: "Show the other one" }).click();
    await expect(title(page)).toHaveText("Surprise for Quentin");
    await expect(page.getByRole("button", { name: "Switch back" })).toBeVisible();
    await shoot(page, "app-two-tabs");
    await page.goto("/privacy/");
    await expect(page.getByText("A chat is kept on this device.")).toBeVisible();
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.getByText("Nothing is kept on this device.")).toBeVisible();
    await page.goto("/editor/");
    await settle(page, 1200);
    await expect(title(page)).not.toHaveText(/Bakers|Quentin/);
    await expect(page.getByRole("button", { name: "Show the other one" })).toHaveCount(0);
  });

  test("the tape goes round the whole screen as a story", async ({ page }) => {
    await page.goto("/editor/?poster=night");
    await settle(page, 600);
    await expect(current(page)).toHaveAttribute("data-track", "night");
    await page.locator("body").press("Space");
    const story = page.getByRole("dialog", { name: "Posters in full screen" });
    await expect(story).toBeVisible();
    await expect(story.getByText("3 of 12")).toBeVisible();
    await page.waitForTimeout(500);
    await shoot(page, "app-story");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(story.getByText("5 of 12")).toBeVisible();
    await page.keyboard.press("Space");
    await expect(story.getByRole("button", { name: "Play" })).toBeVisible();
    expect(await serious(page)).toEqual([]);
    // At the last poster the key for the next one stays, and the arrows go on working.
    const next = story.getByRole("button", { name: "Next poster" });
    for (let presses = 0; presses < 7; presses += 1) await next.click();
    await expect(story.getByText("12 of 12")).toBeVisible();
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(story.getByText("11 of 12")).toBeVisible();
    for (let presses = 0; presses < 6; presses += 1) await page.keyboard.press("ArrowLeft");
    await expect(story.getByText("5 of 12")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(story).toBeHidden();
    // The tape stands where the story was left.
    await expect(current(page)).toHaveAttribute("data-track", "silence");
  });

  test("a story runs by itself", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "Play in full screen" }).first().click();
    await expect(page.getByText("1 of 12")).toBeVisible();
    await expect(page.getByText("2 of 12")).toBeVisible({ timeout: 9000 });
  });

  test("messages are found, marked on the tape and shown where they were written", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    await openChat(page, chatOf(90));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    await page.locator("body").press("/");
    const field = page.getByRole("searchbox", { name: "Search in the messages" });
    await expect(field).toBeFocused();
    await field.fill("CAKE");
    const panel = page.getByRole("region", { name: "Messages" }).first();
    await expect(panel.locator(".messages-state")).toContainText(/\d+ messages/);
    await expect(panel.locator("mark").first()).toHaveText("cake");
    expect(await page.locator(".strip-hit").count()).toBeGreaterThan(20);
    await expect(panel).not.toContainText("Rosalind");
    await shoot(page, "app-search");
    await panel.locator(".message button").nth(5).click();
    await expect(panel.locator("[data-here]")).toBeVisible();
    // Reading back does not move the message that was looked for.
    const listed = await panel.locator(".message").count();
    const before = await panel.locator("[data-here]").boundingBox();
    await panel.getByRole("button", { name: "Earlier messages" }).click();
    await expect.poll(() => panel.locator(".message").count()).toBeGreaterThan(listed);
    const after = await panel.locator("[data-here]").boundingBox();
    expect(Math.abs((after?.y ?? 0) - (before?.y ?? 99))).toBeLessThan(80);
    await page.getByRole("button", { name: "Back to the results" }).click();
    await expect(panel.locator("mark").first()).toBeVisible();
    await field.fill("xylophone");
    await expect(panel).toContainText("Nobody wrote that in this period");
    // Whoever empties the field with a hit open is back at the place where the tape stands.
    await field.fill("balloons");
    await panel.locator(".message button").nth(2).click();
    await expect(page.getByRole("button", { name: "Back to the results" })).toBeVisible();
    await field.fill("");
    await expect(page.getByRole("button", { name: "Back to the results" })).toHaveCount(0);
    await expect(panel.locator(".message").first()).toBeVisible();
    expect(await serious(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("figures leave as tables, without the names", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await openChat(page, chatOf(90));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    await page.getByRole("button", { name: "More ways to save" }).click();
    await shoot(page, "app-more-ways");
    await expect(page.getByRole("button", { name: "Save all as ZIP" })).toHaveCount(1);
    const { name, data } = await saved(page, () => page.getByRole("button", { name: "Figures of each person as CSV" }).click());
    const lines = data.toString("utf8").replace("\ufeff", "").trim().split("\r\n");
    expect(name).toBe("Figures of each person.csv");
    expect([lines.length, lines[0].split(",")[1], lines[1].split(",")[0]]).toEqual([4, "Messages", "Member 1"]);
    expect(data.toString("utf8")).not.toContain("Quentin");
    // Something was chosen: the menu goes away.
    await expect(page.getByRole("button", { name: "Figures of each person as CSV" })).toBeHidden();
  });

  test("two halves, two years or a day of one's own are compared", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await openChat(page, chatOf(700, 2, Date.UTC(2023, 5, 1)));
    await expect(page.getByLabel("Period")).toHaveValue("last");
    await page.getByLabel("Period").selectOption("all");
    await row(page, "versus").getByRole("checkbox").check();
    await expect(current(page)).toHaveAttribute("data-track", "versus");
    const panel = page.locator(".figures");
    await panel.getByLabel("Compare").selectOption("years");
    await expect(panel.locator("thead")).toContainText("2024");
    await panel.getByLabel("Compare").selectOption("cut");
    await panel.getByLabel("The second part begins on").fill("2024-02-29");
    await expect(panel.locator("thead")).toContainText("29 February 2024");
    // Typed digit by digit. On the way there are days without a chat, and new figures after each good one.
    const begins = panel.getByLabel("The second part begins on");
    await begins.focus();
    await page.keyboard.type("12152023", { delay: 150 });
    await expect(begins).toHaveValue("2023-12-15");
    await expect(panel.locator("thead")).toContainText("15 December 2023");
    await expect(begins).toBeFocused();
    await begins.fill("2024-02-29");
    await expect(panel.locator("thead")).toContainText("29 February 2024");
    await page.waitForTimeout(500);
    await shoot(page, "app-two-parts");
    await page.getByLabel("Period").selectOption("2024");
    await expect(page.locator(".label-facts")).toContainText("2024");
    // The label with the choice of a period finds room on smaller screens too.
    for (const [width, height] of [[1024, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      await shoot(page, `app-years-${width}`);
      expect(await overflow(page), `years at ${width}`).toEqual([]);
    }
  });

  test("a date that can be read in two ways is asked about", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const line = (date: string, text: string) => `${date}, 10:00 - Ada: ${text}`;
    await openChat(page, { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from([line("1/2/25", "one"), line("1/3/25", "two"), line("1/4/25", "three")].join("\n")) });
    await expect(page.locator(".note")).toContainText("It is not certain whether day or month comes first");
    await expect(page.locator(".label-facts")).toContainText("2 Jan to 4 Jan 2025");
    await shoot(page, "app-unsure-dates");
    await page.getByRole("button", { name: "Read with the day first" }).click();
    await expect(page.locator(".label-facts")).toContainText("1 Feb to 1 Apr 2025");
    await expect(page.locator(".note")).toHaveCount(0);
  });

  test("a table whose columns are not clear asks which is which", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const rows = ["a,b,c", ...Array.from({ length: 12 }, (_, index) => `x${index},${index % 2 ? "Ada" : "Bob"},2025-03-${String(index + 10)}T10:00:00`)];
    await openChat(page, { name: "log.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n").replaceAll("x", "")) });
    const alert = page.getByRole("alert").filter({ hasText: "column" });
    if (await alert.isVisible().catch(() => false)) await page.getByRole("button", { name: "Choose the columns" }).click();
    else {
      await page.getByRole("button", { name: "About this chat" }).click();
      await page.getByRole("button", { name: "Choose the columns" }).click();
    }
    const dialog = page.getByRole("dialog", { name: "Which column is which?" });
    await expect(dialog).toBeVisible();
    const columns = dialog.locator("thead select");
    await columns.nth(0).selectOption("text");
    await columns.nth(1).selectOption("name");
    await columns.nth(2).selectOption("date");
    await shoot(page, "app-columns");
    await dialog.getByRole("button", { name: "Read the table" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".label-facts")).toContainText("12 messages");
    await expect(page.locator(".label-facts")).toContainText("2 people");
  });

  test("a Telegram account offers its chats", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const messages = (count: number) => Array.from({ length: count }, (_, id) => ({ id, type: "message", date: `2025-03-${String((id % 27) + 1).padStart(2, "0")}T14:05:00`, from: id % 3 ? "Ada" : "Bob", from_id: `user${id % 3 ? 1 : 2}`, text: "hello there" }));
    const list = [{ name: "Hikers", type: "private_group", messages: messages(40) }, { name: "Bakers", type: "private_group", messages: messages(90) }];
    await openChat(page, { name: "result.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ chats: { list } })) });
    const dialog = page.getByRole("dialog", { name: "Which chat?" });
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await shoot(page, "app-which-chat");
    await dialog.getByRole("button", { name: /Hikers/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hikers");
    await expect(page.locator(".label-facts")).toContainText("40 messages");
  });

  test("a file that is no chat says what to do, and the open chat stays", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await openChat(page, chatOf(40));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    await openChat(page, { name: "poem.txt", mimeType: "text/plain", buffer: Buffer.from("Roses are red\nand have no date") });
    await expect(page.locator(".note.bad")).toContainText("No messages with a date were found");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    await shoot(page, "app-no-chat");
    await page.locator(".note.bad").getByRole("button", { name: "Close" }).click();
    await expect(page.locator(".note")).toHaveCount(0);
  });

  test("one evening fills a tape as well", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    const lines = Array.from({ length: 80 }, (_, index) => `7/3/2025, ${19 + Math.floor(index / 30)}:${String((index * 2) % 60).padStart(2, "0")} - ${people[index % 3]}: ${talk[index % 8]}`);
    await openChat(page, { name: "evening.txt", mimeType: "text/plain", buffer: Buffer.from(lines.join("\n")) });
    await expect(page.locator(".label-facts")).toContainText("80 messages");
    await page.waitForTimeout(600);
    await shoot(page, "app-one-evening");
    await tape(page).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(current(page)).not.toHaveAttribute("data-track", "total");
    expect(problems).toEqual([]);
  });

  test("a chat of 200,000 messages is read while the page stays awake", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/editor/");
    await settle(page);
    const file = chatOf(1600, 123, Date.UTC(2021, 0, 1));
    await page.evaluate(() => {
      let last = performance.now();
      const state = window as unknown as { longest: number };
      state.longest = 0;
      requestAnimationFrame(function look(now) {
        state.longest = Math.max(state.longest, now - last);
        last = now;
        requestAnimationFrame(look);
      });
    });
    // Whoever changes their mind keeps what was there.
    const club = await page.getByRole("heading", { level: 1 }).textContent();
    await openChat(page, file);
    await page.locator(".busy").getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".busy")).toBeHidden();
    await page.waitForTimeout(3000);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(club ?? "");
    const start = Date.now();
    await openChat(page, file);
    await expect(page.locator(".busy")).toBeVisible();
    // The test itself hands over ten megabytes through the page. From here on it is our own work.
    await page.evaluate(() => Object.assign(window, { longest: 0 }));
    await shoot(page, "app-reading");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin", { timeout: 60_000 });
    const seconds = (Date.now() - start) / 1000;
    const longest = await page.evaluate(() => Math.round((window as unknown as { longest: number }).longest));
    const count = await page.locator(".label-facts li").first().textContent();
    report("large-chat", { megabytes: Math.round(file.buffer.length / 1e5) / 10, seconds, longestFrame: longest, lastYear: count });
    expect(longest).toBeLessThan(700);
  });
});

test.describe("with the keyboard alone", () => {
  test("the tape is wound, the poster saved", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page, 600);
    for (let presses = 0; presses < 40; presses += 1) {
      await page.keyboard.press("Tab");
      if ((await page.evaluate(() => document.activeElement?.getAttribute("role"))) === "slider") break;
    }
    await expect(tape(page)).toBeFocused();
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /^31 December 2025\. The whole tape: 3,594 messages/);
    await page.keyboard.press("ArrowLeft");
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /Days in a row: 95 days in a row/);
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /^11 October 2025\. \d+ messages$/);
    await shoot(page, "app-ordinary-day");
    const { name } = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
    expect(name).toBe("11 October.png");
    await page.keyboard.press("Home");
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /^1 January 2025/);
    await page.keyboard.press("End");
    await expect(tape(page)).toHaveAttribute("aria-valuetext", /The whole tape/);
  });

  test("the arrows leaf through the posters from anywhere", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page, 600);
    await page.locator("body").press("ArrowRight");
    await expect(current(page)).toHaveAttribute("data-track", "week");
    await expect(page.locator(".figures")).toContainText(/Messages by day of the week.*Monday.*Messages by hour.*23:00/);
    await page.locator("body").press("ArrowLeft");
    await expect(current(page)).toHaveAttribute("data-track", "total");
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  /** A finger that is put down, moved and lifted. */
  async function swipe(page: Page, from: [number, number], to: [number, number]) {
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) => client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await touch("touchStart", ...from);
    for (let step = 1; step <= 8; step += 1) await touch("touchMove", from[0] + ((to[0] - from[0]) * step) / 8, from[1] + ((to[1] - from[1]) * step) / 8);
    await touch("touchEnd", ...to);
    await client.detach();
  }

  test("the same journey: wind, leaf, choose, save", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page, 600);
    await shoot(page, "app-phone");
    await shoot(page, "app-phone-whole", true);
    expect(await overflow(page)).toEqual([]);

    // A finger across the poster brings the next one.
    const poster = await page.locator(".stage").boundingBox();
    if (!poster) throw new Error("no poster");
    const middle: [number, number] = [poster.x + poster.width / 2, poster.y + poster.height / 2];
    await swipe(page, middle, [middle[0] - 120, middle[1]]);
    await expect(current(page)).toHaveAttribute("data-track", "week");
    // A finger across the tape winds it.
    const box = await tape(page).boundingBox();
    if (!box) throw new Error("no tape");
    await swipe(page, [250, box.y + 60], [90, box.y + 64]);
    await expect(current(page)).not.toHaveAttribute("data-track", "week");

    await page.getByRole("button", { name: "Figures", exact: true }).click();
    await expect(page.locator(".figures")).toBeVisible();
    await shoot(page, "app-phone-figures", true);
    await page.getByRole("button", { name: "Messages", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search in the messages" }).fill("sandwiches");
    await expect(page.locator("mark").first()).toBeVisible();
    await shoot(page, "app-phone-messages", true);

    await page.getByRole("button", { name: "Square" }).click();
    const save = page.getByRole("button", { name: "Save this poster" });
    await expect(save).toBeInViewport();
    const { data } = await saved(page, () => save.click());
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([1080, 1080]);
    // The message stands above the keys, not on them.
    const [message, key] = [await page.locator(".k-toast").last().boundingBox(), await save.boundingBox()];
    expect((message?.y ?? 9999) + (message?.height ?? 0)).toBeLessThanOrEqual(key?.y ?? 0);
    await page.waitForTimeout(400);
    await shoot(page, "app-phone-saved");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: "Portrait" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "More ways to save" }).click();
    await shoot(page, "app-phone-more");
    const all = await saved(page, async () => {
      await page.locator(".menu").getByRole("button", { name: "Save all as ZIP" }).click();
      // The large key at the lower edge shows how far it is.
      await expect(page.getByRole("button", { name: /^Drawing \d+ of 12$/ })).toBeInViewport();
    });
    expect(all.name).toBe("Posters.zip");
    await expect(save).toBeInViewport();
    expect(problems).toEqual([]);
  });

  test("the story is leafed through with taps, a swipe and its keys", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page, 600);
    await page.getByRole("button", { name: "Play in full screen" }).click();
    const story = page.getByRole("dialog", { name: "Posters in full screen" });
    await expect(story.getByText("1 of 12")).toBeVisible();
    await story.getByRole("button", { name: "Pause" }).tap();
    await page.touchscreen.tap(300, 380);
    await expect(story.getByText("2 of 12")).toBeVisible();
    await page.touchscreen.tap(300, 380);
    await expect(story.getByText("3 of 12")).toBeVisible();
    await page.touchscreen.tap(60, 380);
    await expect(story.getByText("2 of 12")).toBeVisible();
    await swipe(page, [280, 400], [120, 404]);
    await expect(story.locator(".story-count")).toHaveText("3 of 12");
    await shoot(page, "app-phone-story");
    for (const name of ["Previous poster", "Next poster", "Play", "Close"]) {
      const key = story.getByRole("button", { name });
      await expect(key).toBeInViewport({ ratio: 1 });
      const box = await key.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0), name).toBeGreaterThanOrEqual(44);
    }
    await story.getByRole("button", { name: "Next poster" }).tap();
    await expect(story.locator(".story-count")).toHaveText("4 of 12");
    await story.getByRole("button", { name: "Close" }).tap();
    await expect(story).toBeHidden();
  });

  test("the first tap after a quick swipe counts", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page, 600);
    const format = (name: string) => page.getByRole("button", { name, exact: true });
    const [strip, stage] = [await tape(page).boundingBox(), await page.locator(".stage").boundingBox()];
    if (!strip || !stage) throw new Error("no tape");
    await swipe(page, [260, strip.y + 60], [80, strip.y + 62]);
    await format("Square").tap();
    await expect(format("Square")).toHaveAttribute("aria-pressed", "true");
    await swipe(page, [stage.x + stage.width * 0.8, stage.y + 120], [stage.x + stage.width * 0.2, stage.y + 122]);
    await format("Story").tap();
    await expect(format("Story")).toHaveAttribute("aria-pressed", "true");
  });

  test("a finger that scrolls the page leaves the tape where it is", async ({ page }) => {
    await page.goto("/editor/?poster=hour");
    await settle(page, 900);
    await expect(current(page)).toHaveAttribute("data-track", "hour");
    for (const part of [tape(page), page.locator(".stage")]) {
      await page.evaluate(() => window.scrollTo(0, 0));
      const box = await part.boundingBox();
      if (!box) throw new Error("nothing to touch");
      await swipe(page, [60, box.y + 100], [72, box.y - 160]);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60);
      await page.waitForTimeout(700);
      await expect(current(page)).toHaveAttribute("data-track", "hour");
    }
  });

  test("a finger moves the cut of the ring and scrolls beside it", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1200);
    const ring = page.getByRole("slider", { name: "Where the period is cut" });
    await ring.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const start = await ring.getAttribute("aria-valuetext");
    const box = await ring.boundingBox();
    const hold = await page.locator(".ring-hold").boundingBox();
    if (!box || !hold) throw new Error("no ring");
    // The cut stands at the lowest point. A quarter of a turn takes it to the left.
    const [x, y] = [hold.x + hold.width / 2, hold.y + hold.height / 2];
    await swipe(page, [box.x + box.width / 2 - 90, y - 30], [box.x + box.width / 2 - 90, y - 150]);
    await expect(ring).toHaveAttribute("aria-valuetext", start ?? "");
    await ring.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const now = await page.locator(".ring-hold").boundingBox();
    const [holdX, holdY] = [(now?.x ?? x) + 32, (now?.y ?? y) + 32];
    await swipe(page, [holdX, holdY], [holdX - 140, holdY - 60]);
    await expect(ring).toHaveAttribute("aria-valuetext", /^\d+ (?:August|September) 2025$/);
  });

  test("buttons are large enough for a finger", async ({ page }) => {
    for (const route of ["/", "/editor/"]) {
      await page.goto(route);
      await settle(page, 600);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("main button, main select, main input, main [role=slider]")].flatMap((element) => {
          const box = element.getBoundingClientRect();
          // A checkbox belongs to the row around it.
          if (!box.width || element.closest(".hidden-text") || (element instanceof HTMLInputElement && element.type === "checkbox")) return [];
          return box.height < 40 || box.width < 40 ? [`${element.className || element.tagName} ${Math.round(box.width)}×${Math.round(box.height)}`] : [];
        }),
      );
      expect([...new Set(small)]).toEqual([]);
    }
  });
});

test.describe("without a connection", () => {
  test.use({ serviceWorkers: "allow" });
  // The privacy page asks people to try exactly this.
  test("a chat is opened, measured and saved", async ({ page, context }) => {
    await page.goto("/editor/");
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 50_000 });
    await context.setOffline(true);
    await openChat(page, chatOf(90));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Surprise for Quentin");
    const { name, data } = await saved(page, () => page.getByRole("button", { name: "Save this poster" }).click());
    expect([name, data.readUInt32BE(16)]).toEqual(["The whole tape.png", 1080]);
  });
});

test.describe("while the page is still arriving", () => {
  test.use({ javaScriptEnabled: false });
  for (const size of ["phone", "desktop"] as const)
    test(`what is there of the front page stands in its place, ${size}`, async ({ page }) => {
      await page.setViewportSize(sizes[size]);
      let until = "";
      await page.route("/", async (route) => {
        const html = await (await route.fetch()).text();
        expect(html).toContain(until);
        await route.fulfill({ contentType: "text/html; charset=utf-8", body: until ? html.slice(0, html.indexOf(until)) : html });
      });
      const places = async () => {
        await page.goto("/");
        await page.waitForTimeout(200);
        return Promise.all([".hero h1", ".hero-actions"].map(async (query) => (await page.locator(query).boundingBox())?.y ?? -1));
      };
      const whole = await places();
      for (until of ['<div class="stage"', '<div class="hero-panel"', '<div class="window"']) {
        const [title, actions] = await places();
        expect(Math.abs(title - whole[0]), `the headline before ${until}`).toBeLessThan(1);
        expect(Math.abs(actions - whole[1]), `the keys before ${until}`).toBeLessThan(1);
      }
    });
});

test("an address without a page shows the way back", async ({ page }) => {
  const response = await page.goto("/a/tape/that/never/was/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This part of the tape is blank");
  await settle(page);
  await shoot(page, "app-no-page");
  await page.getByRole("link", { name: "Rewind a chat" }).last().click();
  await expect(page).toHaveURL(/\/editor\/$/);
});

test("a cut from the front page arrives in another language too", async ({ page }) => {
  await page.goto("/editor/?poster=versus&cut=2025-10-01&lang=de");
  await page.waitForFunction(() => document.documentElement.lang === "de");
  await expect(page.locator(".compare-table thead")).toContainText("1. Oktober");
  await expect(page.locator('.compare input[type="date"]')).toHaveValue("2025-10-01");
  await expect(current(page)).toHaveAttribute("data-track", "versus");
});

test("other sizes, themes and languages", async ({ page }) => {
  test.setTimeout(120_000);
  for (const [width, height] of [[1024, 768], [900, 700], [800, 600], [768, 1024], [1280, 720], [1920, 1080], [360, 740]]) {
    await page.setViewportSize({ width, height });
    for (const [route, name] of [["/", "home"], ["/editor/?poster=hour", "editor"]]) {
      await page.goto(route);
      await settle(page, 1300);
      await shoot(page, `app-${name}-${width}`, height < 700);
      expect(await overflow(page), `${name} at ${width}`).toEqual([]);
      // However low the window is, some of the posters in the list can be seen and chosen.
      if (name === "editor") expect((await page.locator(".order").boundingBox())?.height, `list at ${width}`).toBeGreaterThan(100);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/editor/?poster=night");
  await settle(page, 900);
  await shoot(page, "app-editor-dark");
  await page.emulateMedia({ colorScheme: "light" });
  for (const language of ["ar", "de", "ja"]) {
    await page.goto(`/editor/?lang=${language}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
    await settle(page, 2500);
    await shoot(page, `app-editor-${language}`);
    await page.goto(`/?lang=${language}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
    await settle(page, 2500);
    await shoot(page, `app-home-${language}`);
  }
  // The language with the longest words and the one that runs from the right, on a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const language of ["ar", "de"]) {
    for (const [route, name] of [["/", "home"], ["/editor/", "editor"]]) {
      await page.goto(`${route}?lang=${language}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
      await settle(page, 1600);
      await shoot(page, `app-${name}-phone-${language}`, true);
      expect(await overflow(page), `${name} on a phone in ${language}`).toEqual([]);
    }
  }
});
