// Messenger and Instagram: "Download your information" as JSON, files named message_1.json.
import { onThisClock } from "./stamp";
import type { Entry, Kind, Reading } from "./types";

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);

/** These files spell every letter beyond ASCII as its single bytes: "Ã©" is "é", taken apart. */
export function mend(text: unknown): string {
  if (typeof text !== "string") return "";
  if (!/[\u0080-\u00ff]/.test(text) || /[\u0100-\uffff]/.test(text)) return text;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(text, (letter) => letter.charCodeAt(0)));
  } catch {
    return text;
  }
}

const parts: [string, Kind][] = [
  ["photos", "photo"],
  ["videos", "video"],
  ["audio_files", "voice"],
  ["gifs", "gif"],
  ["sticker", "sticker"],
  ["files", "file"],
];

export function readMeta(data: unknown): Reading | undefined {
  if (!isObject(data) || !Array.isArray(data.participants) || !Array.isArray(data.messages)) return undefined;
  if (!data.messages.some((message) => isObject(message) && "sender_name" in message && "timestamp_ms" in message)) return undefined;
  const entries: Entry[] = [];
  let notices = 0;
  for (const message of data.messages) {
    if (!isObject(message) || typeof message.timestamp_ms !== "number") continue;
    const content = mend(message.content);
    // Instagram writes a message for every heart.
    if (/^(?:Reacted \S+ to your message|Liked a message)\s*$/.test(content) || message.is_geoblocked_for_viewer === true) {
      notices += 1;
      continue;
    }
    const kind: Kind = message.is_unsent === true ? "deleted" : "call_duration" in message ? "call" : (parts.find(([key]) => message[key])?.[1] ?? "text");
    const link = isObject(message.share) && typeof message.share.link === "string" && !content.includes(message.share.link) ? ` ${message.share.link}` : "";
    entries.push({ at: onThisClock(message.timestamp_ms), name: mend(message.sender_name) || "?", text: kind === "call" ? "" : `${content}${link}`.trim(), kind });
  }
  return { title: mend(data.title), source: "meta", entries, notices, skipped: 0, sure: true };
}
