// Reads chats that are written line by line: WhatsApp on every phone, KakaoTalk, LINE, texts
// copied out of WhatsApp Web or Telegram, and anything else with a date at the start of a line.
import { DAY } from "./clock";
import { sort } from "./kinds";
import { bare, clockOf, digits, momentOf, months, orderOf, readStamp, type Stamp } from "./stamp";
import type { DayOrder, Entry, Kind, Order, Reading, Source } from "./types";

type Piece = { stamp: Stamp; name: string; raw: string };
type Found = Omit<Reading, "title">;
/** Finds out what a message is, or that it is none. */
type Sorter = (raw: string) => Pick<Entry, "kind" | "text" | "edited"> | undefined;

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

function finish(pieces: Piece[], notices: number, source: Source, order: Order, sorter: Sorter = sort): Found {
  const guess = orderOf(pieces.map((piece) => piece.stamp));
  const used: DayOrder = order === "auto" ? guess.order : order;
  const entries: Entry[] = [];
  let skipped = 0;
  let unsigned = notices;
  for (const [index, { stamp, name, raw }] of pieces.entries()) {
    const at = momentOf(stamp, order === "auto" ? (guess.each?.[index] ?? used) : used);
    if (at === undefined) {
      skipped += 1;
      continue;
    }
    const sorted = sorter(raw);
    if (!sorted) unsigned += 1;
    else entries.push({ at, name, ...sorted });
  }
  return { source, entries, notices: unsigned, skipped, order: used, sure: guess.sure || order !== "auto" };
}

/** More than two words that no name has: "changed the subject to". */
const isSentence = (name: string): boolean => (name.match(/(?:^|\s)\p{Ll}{2,}/gu)?.length ?? 0) > 2;
/** "Ada changed the subject to “Trip: Rome”" looks like a message from a person with a very long name. */
function withoutNotices(found: Found): Found {
  const counts = new Map<string, number>();
  for (const { name } of found.entries) counts.set(name, (counts.get(name) ?? 0) + 1);
  const names = [...counts.keys()];
  const wrong = new Set(names.filter((name) => (counts.get(name) ?? 0) <= 3 && name.length > 18 && (/["“«„]|\shttps?$/.test(name) || (isSentence(name) && names.some((other) => other !== name && name.startsWith(`${other} `))))));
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
    } else if (rows.length && line.trim() && !koreanDay.test(line)) rows[rows.length - 1].more += `\n${line}`;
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
  if (/^.{0,120}(?:카카오톡|KakaoTalk)/i.test(source)) return finish(pieces, notices, "kakao", order, (raw) => kindOfWords(bare(raw).trim()));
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

/** LINE and KakaoTalk leave a word where something was sent. */
const attachmentWords: [RegExp, Kind][] = [
  [/^(?:\[(?:photo|写真|照片|圖片|รูป)\]|사진(?: \d+장)?)$/i, "photo"],
  [/^(?:\[(?:video|動画|影片|วิดีโอ)\]|동영상)$/i, "video"],
  [/^(?:\[(?:sticker|スタンプ|貼圖|สติกเกอร์)\]|이모티콘)$/i, "sticker"],
  [/^(?:\[(?:voice message|ボイスメッセージ|語音訊息)\]|음성메시지)$/i, "voice"],
  [/^(?:\[(?:file|ファイル|檔案)\]|파일: )/i, "file"],
  [/^(?:☎|보이스톡|페이스톡|그룹콜)/, "call"],
  [/^삭제된 메시지입니다\.?$/, "deleted"],
];
const kindOfWords = (text: string): { kind: Kind; text: string } => {
  const kind = attachmentWords.find(([pattern]) => pattern.test(text))?.[1];
  return kind ? { kind, text: "" } : { kind: "text", text };
};

/**
 * LINE: a line with the day, then "14:05<tab>Ada<tab>hello". Long messages stand in quotes. The day is
 * 2025/03/12(Wed), 2025.03.12 Wednesday or 2025/03/12（三）, and on English phones Wed, 03/12/2025.
 */
const lineDay = /^(?:\p{L}[\p{L}\p{M}.]{0,15},?\s+)?(\d{1,4})\s?[./年-]\s?(\d{1,2})\s?[./月-]\s?(\d{1,4})日?(?:\s?[(（][^()（）]{1,12}[)）]|\s\D{1,14})?$/u;
const lineClock = /^[^\t\n\d]{0,6}\d{1,2}:\d\d[^\t\n\d]{0,6}\t[^\t\n]+\t/m;
/** KakaoTalk on a computer: "---- 2025년 3월 12일 수요일 ----", then "[Ada] [오후 2:05] hello". */
const kakaoDay = /^-{4,}\s*(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})\D.*-{4,}$/;
/** The same in English: "---- Wednesday, March 12, 2025 ----". */
const kakaoEnglish = /^-{4,}\s*[a-z]+,\s([a-z]{3})[a-z]*\s(\d{1,2}),\s(\d{4})\s*-{4,}$/i;
const kakaoLine = /^\[([^\]]{1,80})\] \[([^\]]{3,20})\] (.*)$/;
/** On a computer KakaoTalk writes without a time who came and went: "민준님이 나갔습니다." */
const kakaoNotice = /^(?:.{1,80}님(?:이|을|께서) .{0,200}(?:나갔습니다|들어왔습니다|초대(?:했|하였)습니다|내보냈습니다|되었습니다)|채팅방 관리자가 메시지를 가렸습니다|.{1,80} (?:left|joined|entered|invited .{1,200} to) (?:this|the) chat ?room)\.?$/i;
/** On a phone KakaoTalk writes the whole date on every line, and once more above each day. */
const koreanDay = /^\s*\d{4}년 \d{1,2}월 \d{1,2}일 .요일\s*$/;

type Day = Pick<Stamp, "a" | "b" | "c" | "yearFirst">;
function dayIn(line: string, isKakao: boolean): Day | undefined {
  const english = isKakao ? kakaoEnglish.exec(line) : null;
  if (english) return { a: Number(english[3]), b: months.indexOf(english[1].toLowerCase()) + 1, c: Number(english[2]), yearFirst: true };
  const found = (isKakao ? kakaoDay : lineDay).exec(line);
  return found ? { a: Number(found[1]), b: Number(found[2]), c: Number(found[3]), yearFirst: found[1].length > 2 } : undefined;
}

export function readDailyLines(source: string, order: Order): Found | undefined {
  const isKakao = /^-{4,}\s*(?:\d{4}\D|[a-z]+,\s[a-z]+\s\d).*-{4,}$/im.test(source);
  if (!isKakao && !lineClock.test(source)) return undefined;
  const pieces: Piece[] = [];
  let today: Day | undefined;
  let notices = 0;
  let last: Piece | undefined;
  for (const [raw] of source.matchAll(/[^\n]+/g)) {
    const line = digits(bare(raw).slice(0, 40)) + bare(raw).slice(40);
    const day = dayIn(line.trim(), isKakao);
    if (day) {
      today = day;
      last = undefined;
      continue;
    }
    if (!today) continue;
    const [clock, name, ...words] = isKakao ? (([, person, time, said]) => [time, person, said])(kakaoLine.exec(line) ?? ["", "", "", ""]) : line.split("\t");
    const time = clock ? clockOf(clock) : -1;
    if (time >= 0 && name && words.length) {
      last = { stamp: { ...today, named: false, time, shape: "day", rest: "" }, name: name.trim(), raw: words.join("\t").trim() };
      pieces.push(last);
    } else if (time >= 0) {
      notices += 1;
      last = undefined;
    } else if (isKakao && kakaoNotice.test(line.trim())) notices += 1;
    else if (last && raw.trim()) last.raw += `\n${raw}`;
  }
  const unquoted = (text: string) => (/^"[^"]*\n[\s\S]*"$/.test(text) ? text.slice(1, -1) : text);
  return pieces.length ? finish(pieces, notices, isKakao ? "kakao" : "line", order, (raw) => kindOfWords(unquoted(raw))) : undefined;
}

/** LINE and KakaoTalk say in the first line whose chat it is. */
const titles = [/^\[LINE\] Chat history (?:with|in) (.+)$/i, /^\[LINE\] (.+)とのトーク履歴$/, /^\[LINE\] ?[與与和](.+)的聊天[記记][錄录]$/, /^(.+?) ?님과 카카오톡 대화$/, /^(.+?)(?: \d+)? 카카오톡 대화$/, /^KakaoTalk Chats with (.+)$/i, /^(.+?)(?: \d+)? KakaoTalk Chats$/i];
export function titleIn(text: string): string {
  const line = bare(text.slice(0, 300).split("\n")[0]).trim();
  for (const pattern of titles) {
    const found = pattern.exec(line);
    if (found) return found[1].trim();
  }
  return "";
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
