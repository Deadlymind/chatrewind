// Made-up chats for the tests, and what every journey through the workspace needs.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

const day = 86_400_000;
export const people = ["Quentin", "Rosalind", "Tobias"];
export const talk = ["The surprise is on Friday", "Who brings the cake", "Balloons are ordered 🎈", "He must not see this", "https://bakery.example/cake", "Photo of the cake", "Friday it is 😂", "The cake is a lie"];

export type ChatFile = { name: string; mimeType: string; buffer: Buffer };
export const textFile = (name: string, lines: readonly string[]): ChatFile => ({ name, mimeType: "text/plain", buffer: Buffer.from(lines.join("\n")) });

/** The time as an Android phone writes it. */
export function stampOf(time: number): string {
  const when = new Date(time);
  return `${when.getUTCDate()}/${when.getUTCMonth() + 1}/${when.getUTCFullYear()}, ${String(when.getUTCHours()).padStart(2, "0")}:${String(when.getUTCMinutes()).padStart(2, "0")}`;
}

/** A chat of three people as an Android phone writes it. The title of the file is a secret as well. */
export function chatOf(days: number, each = 6, from = Date.UTC(2025, 0, 6), name = "Surprise for Quentin"): ChatFile {
  const lines: string[] = [];
  for (let at = 0; at < days; at += 1) {
    if (at > 20 && at < 29) continue;
    for (let index = 0; index < each + (at % 5); index += 1) {
      const time = from + at * day + (8 + ((index * 5 + at) % 15)) * 3_600_000 + index * 60_000;
      lines.push(`${stampOf(time)} - ${people[(index + at) % 7 < 4 ? 0 : (index * at) % 3]}: ${talk[(index + 3 * at) % talk.length]}`);
    }
  }
  return textFile(`WhatsApp Chat with ${name}.txt`, lines);
}

export const tape = (page: Page) => page.getByRole("slider", { name: "Position on the tape" });
export const row = (page: Page, track: string) => page.locator(`.order li[data-track="${track}"]`);
export const current = (page: Page) => page.locator(".order li[aria-current]");

/** What is saved while `act` runs. */
export async function saved(page: Page, act: () => Promise<unknown>): Promise<{ name: string; data: Buffer }> {
  const coming = page.waitForEvent("download").catch(async ({ message }: Error) => {
    throw new Error(`${message}\nThe page says: ${(await page.locator(".save-keys, .k-toast").allInnerTexts()).join(" | ")}`);
  });
  const [download] = await Promise.all([coming, act()]);
  return { name: download.suggestedFilename(), data: readFileSync(await download.path()) };
}

export async function openChat(page: Page, file: ChatFile, button = "Open a chat"): Promise<void> {
  const waiting = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).first().click();
  await (await waiting).setFiles(file);
}

/**
 * Puts on the device what the page kept on 22 December 2026, when somebody had asked it to: a chat with a
 * nickname for the first person, and square posters. It does not say yet whose the nickname is.
 */
export async function leaveEarlierWork(page: Page): Promise<void> {
  const { name, buffer } = chatOf(40);
  await page.evaluate(
    ([name, text]) =>
      new Promise<void>((done, failed) => {
        const asking = indexedDB.open("loadout", 1);
        asking.onupgradeneeded = () => asking.result.createObjectStore("drafts");
        asking.onerror = () => failed(asking.error);
        asking.onsuccess = () => {
          const work = asking.result.transaction("drafts", "readwrite");
          const at = Date.now() - 86_400_000;
          const chat = { files: [new File([text], name, { type: "text/plain" })], way: { order: "auto" }, period: "all", compare: { kind: "halves" }, nicknames: { 0: "The birthday child" } };
          work.objectStore("drafts").put({ version: 1, at, value: chat }, "chat");
          work.objectStore("drafts").put({ version: 1, at, value: { off: ["versus"], colours: {}, format: "square", signed: true } }, "arrangement");
          work.onerror = () => failed(work.error);
          work.oncomplete = () => {
            asking.result.close();
            done();
          };
        };
      }),
    [name, buffer.toString("utf8")] as const,
  );
}
