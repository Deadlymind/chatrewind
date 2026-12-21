export type Order = "auto" | "dmy" | "mdy";
export type Message = { date: number; name: string; text: string };
export type Person = {
  name: string;
  count: number;
  starts: number;
  nights: number;
  words: number;
  emoji: number;
};
export const day = 86400000;
export function parse(text: string, order: Order = "auto") {
  const pattern =
    /^\[?(\d{1,4})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d\d)(?::(\d\d))?(?:\s*([ap])\.?\s*m\.?)?\]?\s*(?:[-–—]\s*)?(.*)$/i;
  const lines = text
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[\u202f\u00a0]/g, " ")
    .split(/\r?\n/);
  let inferred: Order = order;
  if (order === "auto") {
    for (const line of lines) {
      const m = pattern.exec(line);
      if (m && m[1].length < 4 && (+m[1] > 12 || +m[2] > 12)) {
        inferred = +m[1] > 12 ? "dmy" : "mdy";
        break;
      }
    }
  }
  const messages: Message[] = [];
  let last: Message | undefined,
    skipped = 0;
  for (const line of lines) {
    const m = pattern.exec(line);
    if (!m) {
      if (last && line.trim()) last.text += "\n" + line;
      continue;
    }
    last = undefined;
    const colon = m[8].indexOf(":");
    if (colon <= 0 || colon > 150 || !m[8].slice(0, colon).trim()) continue;
    const iso = m[1].length === 4;
    let y = +(iso ? m[1] : m[3]);
    if (y < 100) y += 2000;
    const mo = +(iso || inferred !== "mdy" ? m[2] : m[1]),
      d = +(iso ? m[3] : inferred === "mdy" ? m[2] : m[1]),
      hour = +m[4],
      min = +m[5],
      sec = +(m[6] || 0);
    const h = m[7] ? (hour % 12) + (m[7].toLowerCase() === "p" ? 12 : 0) : hour;
    const date = Date.UTC(y, mo - 1, d, h, min, sec);
    if (
      y < 1990 ||
      y > 2200 ||
      mo < 1 ||
      mo > 12 ||
      d < 1 ||
      new Date(date).getUTCDate() !== d ||
      hour > 23 ||
      min > 59 ||
      sec > 59 ||
      (m[7] && (hour < 1 || hour > 12))
    ) {
      skipped++;
      continue;
    }
    last = {
      date,
      name: m[8].slice(0, colon).trim(),
      text: m[8].slice(colon + 1).trim(),
    };
    messages.push(last);
  }
  if (!messages.length)
    throw Error(
      "No dated messages found. Try another date order or export a WhatsApp chat as text without media.",
    );
  messages.sort((a, b) => a.date - b.date);
  return { messages, skipped, order: inferred };
}
function add<T>(map: Map<T, number>, key: T) {
  map.set(key, (map.get(key) || 0) + 1);
}
function top<T>(map: Map<T, number>, limit: number) {
  return Array.from(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}
const stop = new Set(
  "the and for that was are have this but with you your can will just not what how yes here there all okay from would very too its our out now one more let about got been then they que por los las les des une dans est sur pour".split(
    " ",
  ),
);
const emoji =
  /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\uFE0E]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*/gu;
export function stats(messages: Message[]) {
  const people = new Map<string, Person>(),
    emojis = new Map<string, number>(),
    words = new Map<string, number>(),
    days = new Map<number, number>();
  const hours = Array(24).fill(0) as number[],
    week = Array(7).fill(0) as number[];
  let prev = -Infinity,
    night = 0,
    wordCount = 0,
    emojiCount = 0;
  for (const m of messages) {
    const date = new Date(m.date),
      hour = date.getUTCHours(),
      key = Math.floor(m.date / day);
    const person = people.get(m.name) || {
      name: m.name,
      count: 0,
      starts: 0,
      nights: 0,
      words: 0,
      emoji: 0,
    };
    if (m.date - prev >= 8 * 3600000) person.starts++;
    if (hour < 5) {
      night++;
      person.nights++;
    }
    person.count++;
    prev = m.date;
    hours[hour]++;
    week[(date.getUTCDay() + 6) % 7]++;
    add(days, key);
    const clean = m.text.replace(
      /https?:\/\/\S+|<?(?:media|image|video|audio|sticker|document|gif|contact card) omitted>?|(?:<attached:.*?>)|this message was deleted/gi,
      " ",
    );
    const tokens =
      clean.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
    wordCount += tokens.length;
    person.words += tokens.length;
    for (const w of tokens)
      if (w.length > 2 && w.length < 32 && !stop.has(w) && !/^\d+$/.test(w))
        add(words, w);
    for (const mark of clean.match(emoji) || []) {
      add(emojis, mark);
      person.emoji++;
      emojiCount++;
    }
    people.set(m.name, person);
  }
  let streak = 0,
    run = 0,
    last = -Infinity,
    end = 0;
  for (const d of days.keys()) {
    run = d === last + 1 ? run + 1 : 1;
    last = d;
    if (run > streak) {
      streak = run;
      end = d;
    }
  }
  const ranked = Array.from(people.values()).sort((a, b) => b.count - a.count);
  return {
    total: messages.length,
    ranked,
    hours,
    week,
    night,
    days,
    streak,
    end,
    wordCount,
    emojiCount,
    words: top(words, 12),
    emojis: top(emojis, 8),
    busiest: top(days, 1)[0],
    peak: hours.indexOf(Math.max(...hours)),
    first: messages[0]?.date,
    last: messages.at(-1)?.date,
  };
}
export function sampleText() {
  const lines: string[] = [];
  const texts = [
    "Coffee before the train? ☕",
    "I booked the tickets 🎫",
    "See you at the beach 🌊",
    "Absolutely 😂",
    "Sunset picnic tomorrow? 🍑",
    "Already on my way 🚲",
    "That photo! 😭",
    "saved you a seat 💛",
    "Can we go hiking again? 🌲",
    "Bring the camera 📸",
    "This weekend is perfect ✨",
    "Who has the playlist? 🎶",
    "Meet at the park 🌻",
    "Pizza tonight? 🍕",
    "Always 😂😂",
    "Let’s plan another trip 💫",
  ];
  for (let i = 0; i < 310; i++) {
    if (i % 17 === 7 || i % 23 === 4 || i % 37 === 3) continue;
    const date = new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10);
    for (let j = 0; j < 5 + ((i * 7) % 27); j++) {
      const slot = (i * 43 + j * 17) % 103;
      const h = slot < 45 ? 18 + (slot % 5) : (j * 17 + i * 3) % 24;
      const name = ["Maya", "Theo", "Aya", "Sami", "Maya", "Theo", "Maya"][
        (i + j * 3) % 7
      ];
      lines.push(
        `[${date}, ${String(h).padStart(2, "0")}:${String((j * 7) % 60).padStart(2, "0")}] ${name}: ${texts[(i * 31 + j * 9) % texts.length]}`,
      );
    }
  }
  return lines.join("\n");
}
export const hourLabel = (h: number) => String(h).padStart(2, "0") + ":00";
export const fmt = (n: number) => n.toLocaleString("en-US");
export function paint(
  c: HTMLCanvasElement,
  s: ReturnType<typeof stats>,
  color: string,
) {
  c.width = 1080;
  c.height = 1350;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#191728";
  ctx.fillRect(0, 0, 1080, 1350);
  function label(
    value: string,
    x: number,
    y: number,
    size: number,
    fill = "#fff",
  ) {
    ctx!.fillStyle = fill;
    ctx!.font = `bold ${size}px Arial,sans-serif`;
    ctx!.fillText(value, x, y, 920);
  }
  label("CHAT REWIND", 72, 110, 32, color);
  label("Our chat in numbers", 72, 247, 85);
  label(fmt(s.total), 64, 480, 190, color);
  label("messages exchanged", 72, 552, 46);
  label(fmt(s.days.size), 72, 740, 96);
  label("active days", 72, 800, 36, "#c8c4d8");
  label(fmt(s.streak), 570, 740, 96);
  label("day streak", 570, 800, 36, "#c8c4d8");
  const peak = Math.max(...s.hours);
  s.hours.forEach((v, i) => {
    ctx.fillStyle = i === s.peak ? color : "#625777";
    const h = 8 + (180 * v) / peak;
    ctx.fillRect(72 + i * 39, 1100 - h, 29, h);
  });
  label(hourLabel(s.peak) + " · peak hour", 72, 1184, 44, color);
  label("chatrewind.deadlymind.com", 72, 1285, 28, "#cdc8db");
}
