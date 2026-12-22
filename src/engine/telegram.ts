// Telegram Desktop: "Export chat history" as JSON, one chat or the whole account.
import { readMoment, momentOf } from "./stamp";
import type { Entry, Kind, Reading } from "./types";

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const word = (value: unknown): string => (typeof value === "string" ? value : "");

/** The text is a string, or a list of strings and formatted pieces. */
const textOf = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map((part) => (typeof part === "string" ? part : isObject(part) ? word(part.text) : "")).join("") : "");

function kindOf(message: Loose): Kind {
  const type = word(message.media_type);
  if (type === "sticker") return "sticker";
  if (type === "animation") return "gif";
  if (type === "voice_message" || type === "audio_file") return "voice";
  if (type.startsWith("video")) return "video";
  if (message.photo) return "photo";
  if (message.contact_information) return "contact";
  if (message.location_information) return "place";
  if (message.poll) return "poll";
  if (message.file) return "file";
  return "text";
}

export type Choice = { title: string; count: number };
const messagesIn = (chat: unknown): unknown[] => (isObject(chat) && Array.isArray(chat.messages) ? chat.messages : []);
const chatsIn = (data: Loose): unknown[] => (isObject(data.chats) && Array.isArray(data.chats.list) ? data.chats.list : []);

/** The chats of a whole account, or nothing when the file holds a single one. */
export function telegramChoices(data: unknown): Choice[] | undefined {
  if (!isObject(data)) return undefined;
  const list = chatsIn(data);
  return list.length ? list.map((chat) => ({ title: isObject(chat) ? word(chat.name) || word(chat.type).replaceAll("_", " ") : "", count: messagesIn(chat).length })) : undefined;
}

export function readTelegram(data: unknown, pick?: number): Reading | undefined {
  if (!isObject(data)) return undefined;
  const chat = pick === undefined ? data : chatsIn(data)[pick];
  if (!isObject(chat) || !messagesIn(chat).some((message) => isObject(message) && "date" in message && ("from_id" in message || "actor_id" in message))) return undefined;
  // Two people in a group may have the same name. The second one gets a number behind it.
  const names = new Map<string, string>();
  const taken = new Map<string, number>();
  const nameOf = ({ from, from_id: id }: Loose): string => {
    const plain = word(from).trim() || word(id) || "?";
    const key = word(id) || plain;
    const known = names.get(key);
    if (known) return known;
    const count = (taken.get(plain) ?? 0) + 1;
    taken.set(plain, count);
    names.set(key, count > 1 ? `${plain} (${count})` : plain);
    return names.get(key) ?? plain;
  };
  const entries: Entry[] = [];
  let notices = 0;
  let skipped = 0;
  for (const message of messagesIn(chat)) {
    if (!isObject(message)) continue;
    if (message.type !== "message") {
      notices += 1;
      continue;
    }
    const found = readMoment(word(message.date));
    const at = found && "at" in found ? found.at : found && momentOf(found, "dmy");
    if (at === undefined) {
      skipped += 1;
      continue;
    }
    const kind = kindOf(message);
    entries.push({ at, name: nameOf(message), text: kind === "poll" && isObject(message.poll) ? word(message.poll.question) : textOf(message.text), kind });
  }
  return { title: word(chat.name), source: "telegram", entries, notices, skipped, sure: true };
}
