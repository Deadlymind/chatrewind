// Reads chats that are written line by line: WhatsApp on every phone, KakaoTalk, LINE, texts
// copied out of WhatsApp Web or Telegram, and anything else with a date at the start of a line.
import { DAY } from "./clock";
import { sort } from "./kinds";
import { bare, clockOf, digits, momentOf, orderOf, readStamp, type Stamp } from "./stamp";
import type { DayOrder, Entry, Kind, Order, Reading, Source } from "./types";

type Piece = { stamp: Stamp; name: string; raw: string };
type Found = Omit<Reading, "title">;

/** The end of a line with the phone's signs still in it, counted from the back. */
function rawTail(line: string, length: number): string {
  let at = line.length;
  for (let left = length; at > 0 && left > 0; at -= 1) if (bare(line[at - 1])) left -= 1;
  return line.slice(at);
}

/** Splits "Ada: hello" and "<Ada> hello". Undefined for a line without a sender. */
function split(rest: string): { name: string; raw: string } | undefined {
  const angled = /^<([^<>]{1,80})>\s?(.*)$/.exec(bare(rest));
  if (angled) return { name: angled[1].trim(), raw: angled[2] };
  const colon = rest.indexOf(":");
  if (colon <= 0 || colon > 150) return undefined;
  const name = bare(rest.slice(0, colon)).replace(/^~\s?/, "").trim();
  return name ? { name, raw: rest.slice(colon + 1).replace(/^\s+/, "") } : undefined;
}

function finish(pieces: Piece[], notices: number, source: Source, order: Order, notes = true): Found {
  const guess = orderOf(pieces.map((piece) => piece.stamp));
  const used: DayOrder = order === "auto" ? guess.order : order;
  const entries: Entry[] = [];
  let skipped = 0;
  let unsigned = notices;
  for (const { stamp, name, raw } of pieces) {
    const at = momentOf(stamp, used);
    if (at === undefined) {
      skipped += 1;
      continue;
    }
    const sorted: { kind: Kind; text: string } | undefined = notes ? sort(raw) : { kind: "text", text: bare(raw).trim() };
    if (!sorted) unsigned += 1;
    else entries.push({ at, name, ...sorted });
  }
  return { source, entries, notices: unsigned, skipped, order: used, sure: guess.sure || order !== "auto" };
}

/** "Ada changed the subject to “Trip: Rome”" looks like a message from a person with a very long name. */
function withoutNotices(found: Found): Found {
  const counts = new Map<string, number>();
  for (const { name } of found.entries) counts.set(name, (counts.get(name) ?? 0) + 1);
  const names = [...counts.keys()];
  const wrong = new Set(names.filter((name) => (counts.get(name) ?? 0) <= 3 && name.length > 18 && (/["“«„]/.test(name) || names.some((other) => other !== name && name.startsWith(`${other} `) && name.length > other.length + 12))));
  if (!wrong.size) return found;
  const entries = found.entries.filter((entry) => !wrong.has(entry.name));
  return { ...found, entries, notices: found.notices + found.entries.length - entries.length };
}

export function readDatedLines(source: string, order: Order, progress?: (done: number) => void): Found {
  // Every line with a date, and what follows it up to the next one.
  const rows: { stamp: Stamp; line: string; more: string }[] = [];
  const shapes = new Map<string, number>();
  // A large file is walked, not split into a second array of strings.
  for (const { 0: line, index } of source.matchAll(/[^\n]+/g)) {
    const stamp = readStamp(line);
    if (stamp) {
      if (progress && rows.length % 10_000 === 0) progress(index / source.length);
      shapes.set(stamp.shape, (shapes.get(stamp.shape) ?? 0) + 1);
      rows.push({ stamp, line, more: "" });
    } else if (rows.length && line.trim()) rows[rows.length - 1].more += `\n${line}`;
  }
  // Lines of one export all begin alike. A rare other shape is a date that somebody typed;
  // a common one comes from a second phone, joined into the same file.
  const most = Math.max(0, ...shapes.values());
  const headers = new Set([...shapes].filter(([, count]) => count * 5 >= most).map(([shape]) => shape));
  const pieces: Piece[] = [];
  let last: Piece | undefined;
  let notices = 0;
  for (const { stamp, line, more } of rows) {
    if (!headers.has(stamp.shape)) {
      if (last) last.raw += `\n${line}${more}`;
      continue;
    }
    const parts = split(line.includes("\u200e") ? rawTail(line, stamp.rest.length) : stamp.rest);
    last = parts ? { stamp, name: parts.name, raw: parts.raw + more } : undefined;
    if (last) pieces.push(last);
    else notices += 1;
  }
  return withoutNotices(finish(pieces, notices, [...headers].some((shape) => /[[-]/.test(shape)) ? "whatsapp" : "text", order));
}

/** Copied out of Telegram: "Ada, [12.03.2025 14:05]" and the message below it. */
const telegramHead = /^(.{1,80}?),? (\[\d[^\]]{8,30}\])$/;
export function readHeadedLines(source: string, order: Order): Found | undefined {
  const pieces: Piece[] = [];
  let last: Piece | undefined;
  for (const [line] of source.matchAll(/[^\n]+/g)) {
    const head = telegramHead.exec(bare(line).trim());
    const stamp = head ? readStamp(head[2]) : undefined;
    if (head && stamp) {
      last = { stamp, name: head[1].trim(), raw: "" };
      pieces.push(last);
    } else if (last && line.trim()) last.raw += last.raw ? `\n${line}` : line;
  }
  return pieces.length > 1 ? finish(pieces, 0, "telegram", order) : undefined;
}

const attachmentWords: [RegExp, Kind][] = [
  [/^(?:\[(?:photo|写真|照片|圖片|รูป)\]|사진(?: \d+장)?)$/i, "photo"],
  [/^(?:\[(?:video|動画|影片|วิดีโอ)\]|동영상)$/i, "video"],
  [/^(?:\[(?:sticker|スタンプ|貼圖|สติกเกอร์)\]|이모티콘)$/i, "sticker"],
  [/^(?:\[(?:voice message|ボイスメッセージ|語音訊息)\]|음성메시지)$/i, "voice"],
  [/^\[(?:file|ファイル|檔案)\]/i, "file"],
];
const kindOfWords = (text: string): { kind: Kind; text: string } => {
  const kind = attachmentWords.find(([pattern]) => pattern.test(text))?.[1];
  return kind ? { kind, text: "" } : { kind: "text", text };
};

/** LINE: a line with the day, then "14:05<tab>Ada<tab>hello". Long messages stand in quotes. */
const lineDay = /^(\d{4})[./](\d{1,2})[./](\d{1,2})(?:\s?\(.{1,9}\)|\s.{1,12})?$/;
/** KakaoTalk on a computer: "---- 2025년 3월 12일 수요일 ----", then "[Ada] [오후 2:05] hello". */
const kakaoDay = /^-{4,}\s*(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})\D.*-{4,}$/;
const kakaoLine = /^\[([^\]]{1,80})\] \[([^\]]{3,20})\] (.*)$/;

export function readDailyLines(source: string): Found | undefined {
  const isKakao = /^-{4,}\s*\d{4}\D.*-{4,}$/m.test(source);
  if (!isKakao && !/^\d{1,2}:\d\d\t[^\t\n]+\t/m.test(source)) return undefined;
  const entries: Entry[] = [];
  let today: number | undefined;
  let notices = 0;
  let last: Entry | undefined;
  for (const [raw] of source.matchAll(/[^\n]+/g)) {
    const line = digits(bare(raw).slice(0, 40)) + bare(raw).slice(40);
    const day = (isKakao ? kakaoDay : lineDay).exec(line.trim());
    if (day) {
      today = Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
      last = undefined;
      continue;
    }
    if (today === undefined) continue;
    const [clock, name, text] = isKakao ? (([, person, time, words]) => [time, person, words])(kakaoLine.exec(line) ?? ["", "", "", ""]) : line.split("\t");
    const time = clock ? clockOf(clock) : -1;
    if (time >= 0 && name && text !== undefined) {
      last = { at: today + time * 1000, name: name.trim(), ...kindOfWords(text.trim()) };
      entries.push(last);
    } else if (time >= 0) {
      notices += 1;
      last = undefined;
    } else if (last && raw.trim()) last.text += `\n${raw}`;
  }
  for (const entry of entries) if (/^"[^"]*\n[\s\S]*"$/.test(entry.text)) entry.text = entry.text.slice(1, -1);
  return entries.length ? { source: isKakao ? "kakao" : "line", entries, notices, skipped: 0, sure: true } : undefined;
}

/** Signal through the export tool sigtop: blocks of "From:", "Sent:" and the words below an empty line. */
export function readBlocks(source: string): Found | undefined {
  if (!/^From: .+$/m.test(source) || !/^Sent: .+$/m.test(source)) return undefined;
  const entries: Entry[] = [];
  let skipped = 0;
  for (const block of source.split(/\n(?=From: )/)) {
    const name = /^From: (.+?)(?: \(\+?[\d\s-]+\))?$/m.exec(block)?.[1];
    const sent = /^Sent: (.+)$/m.exec(block)?.[1];
    if (!name || !sent) continue;
    const found = /(\d{1,2}) (\p{L}{3})\p{L}* (\d{4}) (\d\d):(\d\d)(?::(\d\d))?/u.exec(sent);
    const day = found ? Date.parse(`${found[1]} ${found[2]} ${found[3]} 00:00 UTC`) : Number.NaN;
    if (!found || !Number.isFinite(day)) {
      skipped += 1;
      continue;
    }
    const at = Math.floor(day / DAY) * DAY + (Number(found[4]) * 3600 + Number(found[5]) * 60 + Number(found[6] ?? 0)) * 1000;
    const body = block.includes("\n\n") ? block.slice(block.indexOf("\n\n") + 2).trim() : "";
    const attached = /^Attachment: (.+)$/m.exec(block)?.[1];
    entries.push({ at, name: name.trim(), text: body, kind: attached && !body ? (/image/.test(attached) ? "photo" : /video/.test(attached) ? "video" : /audio/.test(attached) ? "voice" : "file") : "text" });
  }
  return entries.length ? { source: "signal", entries, notices: 0, skipped, sure: true } : undefined;
}
