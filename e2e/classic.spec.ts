// Chats that are open in one design while somebody looks at the other. Runs with both behind the real web server.
import { expect, type Page, test } from "@playwright/test";
import { button, listen, open, press, shows, stored } from "./both/steps";
import { chatOf, leaveEarlierWork, openChat, row } from "./chats";
import { settle } from "./site";

const chat = chatOf(40);
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const facts = (page: Page) => page.locator(".label-facts");
/** The number of messages, as the classic design prints it. */
const total = (page: Page) => page.locator(".cr-big");
const shoot = (page: Page, name: string) => page.screenshot({ path: `../.shots/classic-${name}.jpg`, type: "jpeg", quality: 82 });
/** Presses the button for the other design while something is open: that opens a tab of its own. */
const aside = async (page: Page, here: "classic" | "new"): Promise<Page> => {
  const [beside] = await Promise.all([page.context().waitForEvent("page"), button(page, here).filter({ visible: true }).first().click()]);
  await shows(beside, here === "new" ? "classic" : "new");
  return beside;
};

test("a chat stays open in its tab while the other design opens beside it, both ways", async ({ page }) => {
  test.setTimeout(120_000);
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open chat" }).click()]);
  await chooser.setFiles(chat);
  await expect(page.getByText("Imported chat")).toBeVisible();
  const messages = (await total(page).textContent()) ?? "";
  await shoot(page, "1-chat");
  // The classic design keeps nothing of a chat, so there is nothing here that the new one could lose or mix up.
  expect(await stored(page)).toEqual({});

  const beside = await aside(page, "classic");
  const problems = listen(beside);
  await settle(beside, 600);
  await openChat(beside, chat);
  await expect(title(beside)).toHaveText("Your chat");
  await expect(facts(beside)).toContainText(`${messages} messages`);
  await shoot(beside, "2-same-chat");
  await expect(total(page)).toHaveText(messages);
  await expect(page.getByText("Imported chat")).toBeVisible();

  // Nobody asked the new design to keep the chat. So the way back opens a tab as well.
  const third = await aside(beside, "new");
  await expect(facts(beside)).toContainText(`${messages} messages`);
  // The tab of the new design goes on working, although the choice is the classic one again.
  await openChat(beside, chatOf(30, 6, undefined, "Bakers"));
  await expect(title(beside)).toHaveText("Bakers");
  await third.reload();
  await shows(third, "classic");
  expect([...faults, ...problems]).toEqual([]);
});

test("a chat from the first day of the new design is found again, although the classic design now comes first", async ({ page }) => {
  const faults = listen(page);
  await page.goto("/editor/");
  await shows(page, "classic");
  await leaveEarlierWork(page);
  await page.reload();
  await expect(page.getByText("Sample conversation")).toBeVisible();
  await page.goto("/privacy/");
  await shows(page, "classic");
  await page.goto("/editor/");
  await press(page, "classic");
  await expect(title(page)).toHaveText("Your chat");
  await expect(page.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
  await row(page, "share").getByRole("button", { name: /Who wrote how much/ }).first().click();
  await expect(page.locator(".deck-stage")).toContainText("The birthday child");
  await shoot(page, "3-earlier");
  // A chat that is kept needs no tab of its own, and is still there after a look at the classic design.
  await press(page, "new");
  await expect(page.getByText("Sample conversation")).toBeVisible();
  await open(page, "/editor/", "new");
  await expect(title(page)).toHaveText("Your chat");
  expect(faults).toEqual([]);
});
