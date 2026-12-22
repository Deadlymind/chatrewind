// From files to a chat: finds out what kind of export it is and calls the right reader.
import { readMeta } from "./meta";
import { readBlocks, readDailyLines, readDatedLines, readHeadedLines, titleIn } from "./lines";
import { bare } from "./stamp";
import { columnsOf, readTable, rowsOf, rowsOfRecords, separatorOf } from "./table";
import { type Choice, readTelegram, telegramChoices } from "./telegram";
import { type Chat, type ColumnRole, type Entry, label, type Order, ReadError, type Reading } from "./types";
import { listZip, openPart } from "./zip";

export const accepted = ".txt,.zip,.json,.jsonl,.csv,.tsv";
/** While it is read, text takes five to thirteen times its size of memory. Beyond this it would fill a computer. */
const largest = 300 * 1024 * 1024;

export type OpenOptions = { order: Order; columns?: ColumnRole[]; pick?: number };
type Opened = { chat: Chat } | { choices: Choice[] };

/** "WhatsApp Chat with Hiking Club.txt" is the chat "Hiking Club", in whatever language the phone speaks. */
export function titleOf(file: string): string {
  const name = bare(file)
    .replace(/^.*[/\\]/, "")
    .replace(/\.\w{2,5}$/, "")
    .replace(/_/g, " ")
    .trim();
  const cut = /^(?:whatsapp[ -]?(?:chat|sohbeti)|chat (?:de|di) whatsapp|discussion whatsapp|conversa do whatsapp|whatsapp-chat|chat whatsapp|\[line\] ?chat history|line chat)[ -]+(?:with|con|avec|mit|com|met|z|dengan|in)?\s*(.+)$/i.exec(name);
  const plain = (cut?.[1] ?? name).replace(/^[-–—\s]+/, "");
  return /^(?:chat|result|messages?(?: \d+)?|export|_?chat)$/i.test(plain) ? "" : plain;
}

function decode(bytes: ArrayBuffer): string {
  const [a, b] = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  const encoding = a === 255 && b === 254 ? "utf-16le" : a === 254 && b === 255 ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes);
}

async function textsOf(file: File): Promise<{ name: string; text: string }[]> {
  if (!file.size) throw new ReadError(label("This file is empty."));
  const [p, k] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (p !== 0x50 || k !== 0x4b) {
    if (file.size > largest) throw new ReadError(label("This text is larger than 300 MB. Export a shorter part of the chat."));
    return [{ name: file.name, text: decode(await file.arrayBuffer()) }];
  }
  const parts = (await listZip(file).catch(() => undefined))?.filter((part) => /\.(?:txt|json|csv)$/i.test(part.name) && !part.name.includes("__MACOSX") && part.size > 0);
  if (!parts) throw new ReadError(label("This ZIP is damaged. Export the chat again."));
  // An iPhone calls it _chat.txt. Messenger splits a long chat into message_1.json, message_2.json …
  const messenger = parts.filter((part) => /(?:^|\/)message_\d+\.json$/i.test(part.name));
  const folders = new Set(messenger.map((part) => part.name.replace(/[^/]*$/, "")));
  if (folders.size > 1) throw new ReadError(label("This archive holds many chats. Unpack it and open the message files of one of them."));
  const wanted = messenger.length ? messenger : [parts.find((part) => /(?:^|\/)_chat\.txt$/i.test(part.name)) ?? parts.sort((a, b) => b.size - a.size)[0]].filter(Boolean);
  if (!wanted.length) throw new ReadError(label("There is no chat text in this ZIP."));
  if (wanted.reduce((sum, part) => sum + part.size, 0) > largest) throw new ReadError(label("This text is larger than 300 MB. Export a shorter part of the chat."));
  try {
    return await Promise.all(wanted.map(async (part) => ({ name: /_chat\.txt$|message_\d+\.json$/i.test(part.name) ? file.name : part.name, text: decode(await openPart(file, part)) })));
  } catch {
    throw new ReadError(label("This ZIP is damaged. Export the chat again."));
  }
}

function parseJson(text: string): unknown {
  const start = /\S/.exec(text)?.[0];
  if (start !== "{" && start !== "[") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // One record on every line. The chat of an iPhone begins with a bracket too: its first line tells.
    try {
      JSON.parse(text.trimStart().split("\n", 1)[0]);
      const records = text.split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line) as unknown);
      return records.length > 1 ? records : undefined;
    } catch {
      return undefined;
    }
  }
}

/** The longest list of records somewhere near the top of a JSON file. */
function recordsIn(data: unknown): unknown[] | undefined {
  if (Array.isArray(data)) return data;
  if (typeof data !== "object" || data === null) return undefined;
  return Object.values(data)
    .filter(Array.isArray)
    .sort((a, b) => b.length - a.length)[0];
}

/** Reads a table, or asks which of its columns is which. */
function readRows(rows: string[][], order: Order, columns?: ColumnRole[]): Omit<Reading, "title"> {
  const table = readTable(rows, order, columns);
  if (table?.entries.length) return table;
  throw new ReadError(columns ? label("No row has a date that can be read. Choose another column for the date.") : label("It is not clear which column of this table is which."), columnsOf(rows, columns));
}

/** Reads one text. Throws a ReadError that says what to do. */
export function readText(name: string, given: string, { order, columns, pick }: OpenOptions, progress?: (done: number) => void): Reading | { choices: Choice[] } {
  const text = given.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (!text.trim()) throw new ReadError(label("This file is empty."));
  const title = titleOf(name);
  const data = parseJson(text);
  if (data !== undefined) {
    const choices = pick === undefined ? telegramChoices(data) : undefined;
    if (choices) return { choices };
    const known = readTelegram(data, pick) ?? readMeta(data);
    if (known) return { ...known, title: known.title || title };
    const records = recordsIn(data);
    const rows = records ? rowsOfRecords(records) : [];
    if (rows.length > 1 && rows[0].length > 1) return { ...readRows(rows, order, columns), title };
    throw new ReadError(label("This JSON file holds no messages with a date."));
  }
  const separator = /\.[ct]sv$/i.test(name) || columns ? separatorOf(text) : undefined;
  if (separator) return { ...readRows(rowsOf(text, separator), order, columns), title };
  const found = readDailyLines(text, order) ?? readBlocks(text) ?? readHeadedLines(text, order);
  if (found) return { ...found, title: titleIn(text) || title };
  const dated = readDatedLines(text, order, progress);
  if (dated.entries.length) return { ...dated, title: titleIn(text) || title };
  const other = separatorOf(text);
  const table = other ? readTable(rowsOf(text, other), order) : undefined;
  if (table?.entries.length) return { ...table, title };
  throw new ReadError(dated.skipped ? label("The dates in this file do not exist in the calendar. Try the other date order.") : label("No messages with a date were found. Export the chat as text and open that file."));
}

/** Joins what was read, sorts it by time and numbers the people. */
export function assemble(readings: readonly Reading[]): Chat {
  const [first] = readings;
  // Two exports of one chat overlap: the same words from the same person at the same time count once.
  // What stands twice in a single export was sent twice.
  const taken = new Map<string, number>();
  const newIn = ({ entries }: Reading): Entry[] => {
    const here = new Map<string, number>();
    return entries.filter(({ at, name, text, kind }) => {
      const key = `${at}\n${name}\n${kind}\n${text}`;
      const count = (here.get(key) ?? 0) + 1;
      here.set(key, count);
      if (count <= (taken.get(key) ?? 0)) return false;
      taken.set(key, count);
      return true;
    });
  };
  const entries = readings.length > 1 ? readings.flatMap(newIn) : [...first.entries];
  // Sorting keeps the order within one minute as the phone wrote it.
  entries.sort((a, b) => a.at - b.at);
  const counts = new Map<string, number>();
  for (const { name } of entries) counts.set(name, (counts.get(name) ?? 0) + 1);
  const people = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const numbers = new Map(people.map((name, index) => [name, index]));
  const sum = (key: "notices" | "skipped") => readings.reduce((total, reading) => total + reading[key], 0);
  return {
    title: first.title,
    source: first.source,
    order: first.order,
    columns: first.columns,
    sure: readings.every((reading) => reading.sure),
    notices: sum("notices"),
    skipped: sum("skipped"),
    people,
    messages: entries.map(({ at, name, text, kind }) => ({ at, who: numbers.get(name) ?? 0, text, kind })),
  };
}

export async function openFiles(files: readonly File[], options: OpenOptions, progress?: (done: number) => void): Promise<Opened> {
  const readings: Reading[] = [];
  for (const [index, file] of files.entries()) {
    for (const { name, text } of await textsOf(file)) {
      const found = readText(name, text, options, (done) => progress?.((index + done) / files.length));
      if ("choices" in found) return found;
      readings.push(found);
    }
  }
  const chat = assemble(readings);
  if (!chat.messages.length) throw new ReadError(chat.skipped ? label("The dates in this file do not exist in the calendar. Try the other date order.") : label("Nobody has written anything in this chat. Open another one."));
  return { chat };
}
