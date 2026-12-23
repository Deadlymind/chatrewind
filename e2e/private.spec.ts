// Other people's words: what can be read on the page and in what is saved while names are covered,
// and what stays on this device once the tab is closed.
import { expect, type Page, test } from "@playwright/test";
import { listZip } from "../src/engine/zip";
import { chatOf, leaveEarlierWork, openChat, people, row, saved, stampOf, textFile } from "./chats";
import { settle, shoot, watch } from "./site";

const hour = 3_600_000;
const members = ["Quentin Morgentau", "Rosalind Amsel", "Tobias Falkenrath"];

/** A chat in which people are named in every way there is: declined, addressed, on a card, in a link, in a notice. */
function gossip() {
  const said = [
    "Quentins Kuchen steht bereit, Quentins Kuchen!",
    "@Rosalind can you bring the plates?",
    "Tobias Falkenrath.vcf (file attached)",
    "https://bakery.example/quentin-morgentau",
    "Write to rosalind.amsel@mail.example",
    "tobias, please bring a chair",
    "Who asks Quentin and Rosalind Amsel",
    "See you at the lake",
  ];
  // In March one word is said more than any other, and it is a name.
  const sayAt = (index: number) => (index % 4 === 1 && index > 90 && index < 170 ? "Das ist Quentins" : said[(index * 3 + (index >> 3)) % said.length]);
  const start = Date.UTC(2025, 1, 3, 9);
  const notices = [`${members[1]} created group “Surprise for Quentin”`, `${members[1]} added ${members[2]}`, `${members[2]} changed the group name from “Surprise for Quentin” to “Quentins Party”`];
  return textFile("WhatsApp Chat with Quentins Party.txt", [
    ...notices.map((notice, index) => `${stampOf(start + index * 60_000)} - ${notice}`),
    ...Array.from({ length: 240 }, (_, index) => `${stampOf(start + hour + index * 7 * hour)} - ${members[index % 7 < 3 ? 0 : index % 2 ? 1 : 2]}: ${sayAt(index)}`),
  ]);
}

/** Everything by which one of them can be recognised, in the page as it stands: texts, tooltips, fields, title, address, notes. */
const traces = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const fields = [...document.querySelectorAll<HTMLInputElement>("input, textarea, select")].map((field) => field.value);
    const all = [document.documentElement.outerHTML, document.title, location.href, ...fields, JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })].join("\n");
    return [...new Set(all.match(/.{0,12}(?:quentin|morgentau|rosalind|amsel|tobias|falkenrath).{0,12}/gi) ?? [])];
  });

/** What lies in the database of the site. */
const stored = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(({ name }) => name === "loadout")) return [];
    return new Promise<string[]>((done, failed) => {
      const asking = indexedDB.open("loadout");
      asking.onerror = () => failed(asking.error);
      asking.onsuccess = () => {
        const keys = asking.result.transaction("drafts").objectStore("drafts").getAllKeys();
        keys.onsuccess = () => {
          asking.result.close();
          done(keys.result.map(String));
        };
      };
    });
  });

const title = (page: Page) => page.getByRole("heading", { level: 1 });
/** The sample has gone, and a chat is on the tape. */
const opened = (page: Page) => expect(page.locator(".label[data-sample]")).toHaveCount(0);
const about = (page: Page) => page.getByRole("button", { name: "About this chat" });
const keepIt = (page: Page) => page.getByRole("checkbox", { name: /Keep this chat on this device/ });
async function keep(page: Page) {
  await about(page).click();
  await keepIt(page).check();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
}
async function nickname(page: Page, name: string, nick: string) {
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await page.getByRole("button", { name: "Write nicknames" }).click();
  const dialog = page.getByRole("dialog", { name: "Nicknames for the posters" });
  await dialog.getByLabel(name).fill(nick);
  await dialog.getByRole("button", { name: "Done" }).click();
}

test("covered names stand nowhere, whatever people wrote about each other", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, gossip());
  await expect(page.locator(".label-facts")).toContainText("240 messages");
  // The words may be read: that alone gives nobody away.
  await page.getByRole("switch", { name: "Words" }).click();
  await expect(page.locator('.rise[data-track="words"]')).toHaveCount(1);
  await row(page, "words").getByRole("button", { name: /The word of the month/ }).first().click();
  for (const [tab, wait] of [["Posters", 0], ["Figures", 0], ["Messages", 700]] as const) {
    const key = page.getByRole("button", { name: tab, exact: true });
    if (await key.isVisible()) await key.click();
    await page.waitForTimeout(300 + wait);
    expect(await traces(page), tab).toEqual([]);
  }
  const panel = page.getByRole("region", { name: "Messages" }).first();
  await expect(panel.locator(".message-name").first()).toHaveText(/^Member \d$/);
  await shoot(page, "app-covered-messages");
  // A search shows its hits in the same way.
  await page.getByRole("searchbox", { name: "Search in the messages" }).fill("plates");
  await expect(panel.locator("mark").first()).toHaveText("plates");
  await expect(panel.locator(".message").first()).toContainText(/@Member \d can you bring the plates/);
  expect(await traces(page), "search").toEqual([]);

  // What leaves the page: the names of the files, and nothing beside the pixels in the pictures.
  const { name, data } = await saved(page, () => page.getByRole("button", { name: "Save all as ZIP" }).click());
  expect(name).toBe("Posters.zip");
  expect(data.toString("latin1")).not.toMatch(/quentin|rosalind|tobias/i);
  const parts = (await listZip(new Blob([new Uint8Array(data)]))) ?? [];
  expect(parts.length).toBeGreaterThan(8);
  for (const part of parts) {
    const kinds = new Set<string>();
    const start = part.at + 30 + Buffer.byteLength(part.name);
    for (let at = start + 8; at < start + part.size; at += 12 + data.readUInt32BE(at)) kinds.add(data.toString("latin1", at + 4, at + 8));
    expect([...kinds], part.name).toEqual(["IHDR", "IDAT", "IEND"]);
  }
  // Nobody asked to keep it, so nothing of it is on the device.
  expect((await stored(page)).filter((key) => key.startsWith("chat"))).toEqual([]);
  expect(problems).toEqual([]);
});

test("a nickname that says a name is told, like the name itself", async ({ page }) => {
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, chatOf(60));
  await opened(page);
  await expect(page.locator(".save-check")).toHaveText("No name and no word can be read");
  await nickname(page, "Quentin", "Big Q");
  await expect(page.locator(".deck-stage")).toContainText("Big Q");
  await expect(page.locator(".save-check")).toHaveText("No name and no word can be read");
  await nickname(page, "Rosalind", "Quentins aunt");
  await expect(page.locator(".deck-stage")).toContainText("Quentins aunt");
  await expect(page.locator(".save-check")).toHaveText("Can be read: 1 name");
});

test("a chat that is kept stays until it is taken out, and even that can be undone", async ({ page }) => {
  await page.goto("/editor/");
  await settle(page);
  const club = (await title(page).textContent()) ?? "";
  await openChat(page, chatOf(40));
  await expect(title(page)).toHaveText("Your chat");
  await nickname(page, "Quentin", "The birthday child");
  await keep(page);
  expect(await stored(page)).toContain("chat");

  // Another chat is only looked at, and somebody asked to keep the first one.
  await openChat(page, chatOf(30, 6, undefined, "Bakers"));
  await expect(title(page)).toHaveText("Bakers");
  await about(page).click();
  await expect(keepIt(page)).not.toBeChecked();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(title(page)).toHaveText("Your chat");
  await settle(page, 600);

  await about(page).click();
  await page.getByRole("button", { name: "Take the chat out" }).click();
  await expect(title(page)).toHaveText(club);
  const told = page.locator(".k-toast").filter({ hasText: "The chat that was kept on this device has been deleted." });
  await expect(told).toBeVisible();
  await expect.poll(async () => (await stored(page)).filter((key) => key.startsWith("chat"))).toEqual([]);
  await told.getByRole("button", { name: "Undo" }).click();
  await expect(title(page)).toHaveText("Your chat");
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await expect(page.locator(".deck-stage")).toContainText("The birthday child");
  await expect.poll(() => stored(page)).toContain("chat");
  await page.reload();
  await expect(title(page)).toHaveText("Your chat");
});

test("a chat that was deleted in another tab is not written back by the one where it is open", async ({ page, context }) => {
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, chatOf(40));
  await expect(title(page)).toHaveText("Your chat");
  await keep(page);
  expect(await stored(page)).toContain("chat");
  const other = await context.newPage();
  await other.goto("/privacy/");
  await other.getByRole("button", { name: "Clear saved work" }).click();
  await expect(other.locator(".clear-work p")).toHaveText("Nothing is kept on this device.");

  // The chat is still open here, and what is changed now stays in this tab.
  await nickname(page, "Quentin", "The birthday child");
  await page.waitForTimeout(1500);
  expect((await stored(page)).filter((key) => key.startsWith("chat"))).toEqual([]);
  await about(page).click();
  await expect(keepIt(page)).not.toBeChecked();
  await keepIt(page).check();
  await expect.poll(() => stored(page)).toContain("chat");
});

test("a chat that was kept by an earlier version of the page still opens", async ({ page }) => {
  await page.goto("/privacy/");
  await settle(page);
  await leaveEarlierWork(page);
  await page.goto("/editor/");
  await expect(title(page)).toHaveText("Your chat");
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await expect(page.locator(".deck-stage")).toContainText("The birthday child");
  await about(page).click();
  await expect(keepIt(page)).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
});

test("a nickname stays with its person when the dates are read in another way", async ({ page }) => {
  const noon = (month: number, day: number, minute: number) => Date.UTC(2025, month, day, 12, minute);
  const [ada, bram] = ["Ada", "Bram"];
  const lines = [
    // Bram writes most, but nearly always on days that cannot be a month.
    ...Array.from({ length: 30 }, (_, index) => [noon(2, 13 + (index % 15), index), bram] as const),
    ...Array.from({ length: 12 }, (_, index) => [noon(2, 1 + (index % 10), index), ada] as const),
    ...Array.from({ length: 3 }, (_, index) => [noon(2, 4 + index, 40 + index), bram] as const),
  ].sort((a, b) => a[0] - b[0]);
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, textFile("WhatsApp Chat with Lake.txt", lines.map(([time, name]) => `${stampOf(time)} - ${name}: hello`)));
  await expect(page.locator(".label-facts")).toContainText("45 messages");
  await nickname(page, bram, "The captain");
  const share = (name: string) => page.locator(".figures-list > div").filter({ hasText: name }).locator("dd");
  await expect(share("The captain")).toContainText("33");
  await about(page).click();
  // Not check(): the choice shows as soon as the file has been read again.
  await page.getByRole("radio", { name: "Month first", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".label-facts")).toContainText("15 messages");
  // The tape has gone back to its end.
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await expect(share("The captain")).toContainText(/^3(?!\d)/);
  await expect(share("Member 1")).toContainText(/^12(?!\d)/);
});

test("the other design opens beside a chat that is only in this tab", async ({ page, context }) => {
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, chatOf(40));
  await expect(title(page)).toHaveText("Your chat");
  const [beside] = await Promise.all([context.waitForEvent("page"), page.locator(".top-actions .ld-design").click()]);
  await beside.waitForLoadState();
  await expect(title(page)).toHaveText("Your chat");
  await expect(page.locator(".label-facts")).toContainText("3 people");
});

test("a link opens beside a chat that is only in this tab", async ({ page, context }) => {
  const pages = page.locator(".top-pages");
  await page.goto("/editor/");
  await settle(page);
  // With the sample alone a link is a link.
  await pages.getByRole("link", { name: "FAQ" }).click();
  await expect(page).toHaveURL(/\/faq\/$/);
  await pages.getByRole("link", { name: "Rewind a chat" }).click();
  await expect(page).toHaveURL(/\/editor\/$/);
  await settle(page);

  await openChat(page, chatOf(40));
  await expect(title(page)).toHaveText("Your chat");
  const [guide] = await Promise.all([context.waitForEvent("page", { timeout: 10_000 }), pages.getByRole("link", { name: "How it works" }).click()]);
  await expect(title(guide)).toHaveText("What each poster counts");
  await guide.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.locator("#menu");
  const [privacy] = await Promise.all([context.waitForEvent("page", { timeout: 10_000 }), menu.getByRole("link", { name: "Privacy" }).click()]);
  await expect(title(privacy)).toHaveText("Your chat goes nowhere");
  await privacy.close();
  await expect(menu).toBeHidden();
  await expect(title(page)).toHaveText("Your chat");
  await expect(page.locator(".label-facts")).toContainText("3 people");

  // A chat that is kept is there again whenever somebody comes back.
  await page.setViewportSize({ width: 1280, height: 800 });
  await keep(page);
  await pages.getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/\/guide\/$/);
  await pages.getByRole("link", { name: "Rewind a chat" }).click();
  await expect(title(page)).toHaveText("Your chat");
});

test("a chat waits while the command palette shows another page", async ({ page }) => {
  await page.goto("/editor/");
  await settle(page);
  await openChat(page, chatOf(40));
  await expect(title(page)).toHaveText("Your chat");
  await nickname(page, "Quentin", "The birthday child");
  await page.getByRole("switch", { name: "Names" }).click();
  await expect(page.locator(".deck-stage")).toContainText("Quentin");
  const goTo = async (name: string) => {
    await page.keyboard.press("ControlOrMeta+Shift+P");
    await page.getByRole("dialog", { name: "Commands" }).getByRole("combobox").fill(name);
    await page.keyboard.press("Enter");
  };
  await goTo("How it works");
  await expect(title(page)).toHaveText("What each poster counts");
  await goTo("Rewind a chat");
  await expect(title(page)).toHaveText("Your chat");
  // It comes back as after any other pause: the nicknames are there, and the names are covered.
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await expect(page.locator(".deck-stage")).toContainText("The birthday child");
  await expect(page.locator(".deck-stage")).not.toContainText("Quentin");
  expect(await stored(page)).not.toContain("chat");
});

test("a second click while a picture is drawn saves nothing twice", async ({ page }) => {
  await page.goto("/editor/");
  await settle(page, 600);
  const names: string[] = [];
  page.on("download", (download) => names.push(download.suggestedFilename()));
  await page.getByRole("button", { name: "Save this poster" }).evaluate((key: HTMLButtonElement) => {
    key.click();
    key.click();
  });
  await expect.poll(() => names.length).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(names).toEqual(["The whole tape.png"]);
});

test("a chat that still waits from the share menu of a phone is told and deleted", async ({ page }) => {
  await page.goto("/privacy/");
  await settle(page);
  await expect(page.getByText("Nothing is kept on this device.")).toBeVisible();
  await page.evaluate(async (text) => {
    const box = await caches.open("loadout-shared");
    await box.put("/shared/0", new Response(text, { headers: { "x-name": "chat.txt", "content-type": "text/plain" } }));
  }, `1/2/2025, 10:00 - ${people[0]}: hello`);
  await page.reload();
  await expect(page.getByText("A chat is kept on this device.")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("Nothing is kept on this device.")).toBeVisible();
  expect(await page.evaluate(() => caches.has("loadout-shared"))).toBe(false);
});
