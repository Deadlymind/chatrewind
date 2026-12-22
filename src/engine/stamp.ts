// Finds the date and time at the start of a line, in the many ways phones print them:
//   [23.09.2025, 02:15:12]   12/30/24, 11:05 PM -   2023년 3월 12일 오후 2:05,   14:05, 12/3/23 -
//   Wednesday, March 12, 2025 at 2:05:07 PM UTC
// Which number is the day and which the month stays open: only the whole file can tell.

export type Stamp = {
  /** The three numbers of the date as printed. A year that comes first is in `a`. */
  a: number;
  b: number;
  c: number;
  yearFirst: boolean;
  /** The month was a word, so `b` is certain. */
  named: boolean;
  /** Seconds since midnight, or -1 when there is no such time. */
  time: number;
  /** Brackets, dash or neither, and what came first. Lines of one export all look alike. */
  shape: string;
  rest: string;
};

const marks = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\u061c]/g;
/** Without the invisible signs that steer the writing direction. */
export const bare = (text: string): string => text.replace(marks, "");

/** Arabic, Persian, Hindi and Bengali digits as 0 to 9. One letter stays one letter. */
export const digits = (text: string): string =>
  text.replace(/[٠-٩۰-۹०-९০-৯]/g, (sign) => {
    const code = sign.charCodeAt(0);
    return String(code - (code >= 0x9e6 ? 0x9e6 : code >= 0x966 ? 0x966 : code >= 0x6f0 ? 0x6f0 : 0x660));
  });

// The words for the half before and the half after noon, from the tables that phones use. Two letters
// can be the beginning of a name as well, so they only count when nothing but the end of the time follows.
const alone = String.raw`(?=\s*(?:[-–—\]),\d]|$))`;
const early = String.raw`上午|凌晨|早上|清晨|오전|午前|ÖÖ|(?:SA|PD|PG)${alone}|dop\.|de\.|ap\.|vm\.|f\.h\.|e paradites|da manhã|prijepodne|priešpiet|priekšpusdienā|пр\.\s?об\.|претпл\.|дп|ү\.ө\.|ص|ق\.?\s?ظ\.?|قبل.?از.?ظهر|π\.?\s?μ\.?|पूर्वाह्न|म\.\s?पू\.|পূর্বাহ্ণ|ਪੂ\.\s?ਦੁ\.|முற்பகல்|ಪೂರ್ವಾಹ್ನ|පෙ\.\s?ව\.|ก่อนเที่ยง|ກ່ອນທ່ຽງ|နံနက်|ጥዋት`;
const late = String.raw`下午|中午|晚上|오후|午後|ÖS|(?:CH|MD|PTG)${alone}|odp\.|pop\.|du\.|ip\.|nm\.|e\.h\.|e pasdites|da tarde|popodne|popiet|pēcpusdienā|сл\.\s?об\.|попл\.|пп|ү\.х\.|م|ب\.?\s?ظ\.?|بعد.?از.?ظهر|μ\.?\s?μ\.?|अपराह्न|म\.\s?उ\.|অপরাহ্ণ|ਬਾ\.\s?ਦੁ\.|பிற்பகல்|ಅಪರಾಹ್ನ|ප\.\s?ව\.|หลังเที่ยง|ຫຼັງທ່ຽງ|ညနေ|ከሰዓት`;
const isLate = new RegExp(`^(?:p\\.?\\s?m\\.?|${late})$`, "iu");
/** "23:59 Uhr", "23:59 ч." */
const oClock = String.raw`(?:\s?(?:Uhr|ч\.?|h\.?)(?![\p{L}\p{N}]))?`;
const halfBefore = String.raw`(?:(${early}|${late}|AM|PM)\s?)?`;
const halfAfter = String.raw`(?:\s?(a\.?\s?m\.?|p\.?\s?m\.?|${early}|${late})(?![\p{L}\p{N}]))?`;
const clock = String.raw`${halfBefore}(\d{1,2})(?:[:.]|\s?h\s?)(\d\d)(?:[:.](\d\d))?${oClock}${halfAfter}`;
const date = String.raw`(\d{1,4})\s?[./\-年년]\s?(\d{1,2})\s?[./\-月월]\s?(\d{1,4})(?:\s?(?:日|일|г\.|\.))?`;
const joint = String.raw`[,،]?\s*(?:(?:à|às|a las|alle|klo|kl\.?|um|om|at|в|о|saat|lúc)\s+)?`;
const open = String.raw`^\s*([\[(]?)`;
const close = String.raw`[\])]?(\s*[-–—]\s*|,\s+|\s*)(.*)$`;
export const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const dateFirst = new RegExp(open + date + joint + clock + close, "iu");
const timeFirst = new RegExp(open + clock + String.raw`[,،]?\s+` + date + close, "iu");
const monthNamed = new RegExp(open + String.raw`(\d{1,2})[-\s.]\s?(${months.join("|")})\p{L}*[-\s.,]+(\d{2,4})` + joint + clock + close, "iu");
const monthFirst = new RegExp(open + String.raw`(${months.join("|")})\p{L}*\.?\s(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})` + joint + clock + close, "iu");
/** Most lines of a long message start with a word: they are ruled out before any pattern runs. */
const maybe = new RegExp(String.raw`^[\s\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\u061c[(]*(?:[\d٠-٩۰-۹०-९০-৯\p{Lo}]|(?:${months.join("|")})\p{L}*\.?\s\d)`, "iu");

function seconds(before: string | undefined, h: string, m: string, s: string | undefined, after: string | undefined): number {
  const half = (before ?? after ?? "").trim();
  let hour = Number(h);
  const minute = Number(m);
  const second = Number(s ?? 0);
  if (hour > 23 || minute > 59 || second > 59) return -1;
  if (half) {
    // Japanese phones count the first hour after noon as 0, all others as 12.
    if (hour > 12) return -1;
    hour = (hour % 12) + (isLate.test(half) ? 12 : 0);
  }
  return hour * 3600 + minute * 60 + second;
}

const monthOf = (name: string): number => months.indexOf(name.toLowerCase().slice(0, 3)) + 1;
const shapeOf = (kind: string, bracket: string, tail: string): string => kind + (bracket ? "[" : /[-–—]/.test(tail) ? "-" : tail.startsWith(",") ? "," : "");

export function readStamp(line: string): Stamp | undefined {
  if (!maybe.test(line)) return undefined;
  const clean = bare(line).replace(/[\u202f\u00a0]/g, " ");
  const text = digits(clean.slice(0, 64)) + clean.slice(64);
  let found = dateFirst.exec(text);
  if (found) {
    const [, bracket, a, b, c, before, h, m, s, after, tail, rest] = found;
    return { a: Number(a), b: Number(b), c: Number(c), yearFirst: a.length > 2, named: false, time: seconds(before, h, m, s, after), shape: shapeOf("d", bracket, tail), rest };
  }
  found = timeFirst.exec(text);
  if (found) {
    const [, bracket, before, h, m, s, after, a, b, c, tail, rest] = found;
    return { a: Number(a), b: Number(b), c: Number(c), yearFirst: a.length > 2, named: false, time: seconds(before, h, m, s, after), shape: shapeOf("t", bracket, tail), rest };
  }
  found = monthNamed.exec(text);
  if (found) {
    const [, bracket, a, month, c, before, h, m, s, after, tail, rest] = found;
    return { a: Number(a), b: monthOf(month), c: Number(c), yearFirst: false, named: true, time: seconds(before, h, m, s, after), shape: shapeOf("n", bracket, tail), rest };
  }
  found = monthFirst.exec(text);
  if (!found) return undefined;
  const [, bracket, month, a, c, before, h, m, s, after, tail, rest] = found;
  return { a: Number(a), b: monthOf(month), c: Number(c), yearFirst: false, named: true, time: seconds(before, h, m, s, after), shape: shapeOf("m", bracket, tail), rest };
}

/** The moment as UTC, or undefined when the calendar has no such day. */
export function momentOf({ a, b, c, yearFirst, named, time }: Pick<Stamp, "a" | "b" | "c" | "yearFirst" | "named" | "time">, order: "dmy" | "mdy"): number | undefined {
  const swap = !yearFirst && !named && order === "mdy";
  const month = swap ? a : b;
  const day = yearFirst ? c : swap ? b : a;
  let year = yearFirst ? a : c;
  if (year < 100) year += 2000;
  // The Buddhist calendar, as Thai phones print it.
  if (year > 2400 && year < 2700) year -= 543;
  if (time < 0 || year < 1990 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const at = Date.UTC(year, month - 1, day);
  return new Date(at).getUTCDate() === day ? at + time * 1000 : undefined;
}

/**
 * Tells day and month apart for a whole file. Phones write a chat in the order it
 * happened, so the right reading runs forward; the wrong one jumps back and forth.
 */
export function orderOf(stamps: readonly Stamp[]): { order: "dmy" | "mdy"; sure: boolean } {
  const open = stamps.filter((stamp) => !stamp.yearFirst && !stamp.named && stamp.time >= 0);
  if (!open.length) return { order: "dmy", sure: true };
  const [dmy, mdy] = (["dmy", "mdy"] as const).map((order) => {
    let impossible = 0;
    let back = 0;
    let path = 0;
    let before: number | undefined;
    for (const stamp of open) {
      const at = momentOf(stamp, order);
      if (at === undefined) {
        impossible += 1;
        continue;
      }
      if (before !== undefined) {
        if (at < before - 3_600_000) back += 1;
        path += Math.abs(at - before);
      }
      before = at;
    }
    return { order, impossible, back, path };
  });
  if (dmy.impossible !== mdy.impossible) return { order: dmy.impossible < mdy.impossible ? "dmy" : "mdy", sure: true };
  if (dmy.back !== mdy.back) return { order: dmy.back < mdy.back ? "dmy" : "mdy", sure: Math.abs(dmy.back - mdy.back) > 1 || Math.min(dmy.back, mdy.back) === 0 };
  // Both run forward: a week in January, or one day in each of nine months. The shorter story is the likelier one.
  return { order: mdy.path < dmy.path ? "mdy" : "dmy", sure: open.every((stamp) => stamp.a === stamp.b) };
}

/** A moment counted from 1970, as the clock of this device would have shown it. */
export const onThisClock = (ms: number): number => ms - new Date(ms).getTimezoneOffset() * 60_000;

/** A date and time in a cell of a table. Without a date it is only a time: see `clockOf`. */
export function readMoment(cell: string): Stamp | { at: number } | undefined {
  const text = digits(bare(cell)).trim();
  if (!text || text.length > 60) return undefined;
  if (/^\d{10}(?:\.\d+)?$/.test(text)) return { at: onThisClock(Number(text) * 1000) };
  if (/^\d{13}$/.test(text)) return { at: onThisClock(Number(text)) };
  // The clock time as written. The offset after it would only move the hours.
  const iso = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?/.exec(text);
  if (iso) {
    const [, y, mo, d, h, m, s] = iso.map(Number);
    return { a: y, b: mo, c: d, yearFirst: true, named: false, time: h > 23 || m > 59 ? -1 : h * 3600 + m * 60 + (s || 0), shape: "iso", rest: "" };
  }
  const plain = readStamp(text.replace(/^(?:mon|tue|wed|thu|fri|sat|sun)\p{L}*,?\s+/iu, ""));
  if (plain) return plain;
  const only = new RegExp(`^${date}$`, "iu").exec(text);
  if (only) return { a: Number(only[1]), b: Number(only[2]), c: Number(only[3]), yearFirst: only[1].length > 2, named: false, time: 0, shape: "date", rest: "" };
  return undefined;
}

/** Seconds since midnight for a cell or a word that holds a time, or -1. */
export function clockOf(cell: string): number {
  const found = new RegExp(`^${clock}$`, "iu").exec(digits(bare(cell)).trim());
  return found ? seconds(found[1], found[2], found[3], found[4], found[5]) : -1;
}
