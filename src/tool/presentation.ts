import { plural, rtl, t } from "@/i18n";
import type { stats } from "./recap";

// Export timestamps are wall-clock values stored as UTC. Changing language
// must never shift a date, hour or year into the device's time zone.
export function formats(lang: string) {
  const numbers = new Intl.NumberFormat(lang);
  const years = new Intl.NumberFormat(lang, { useGrouping: false });
  const hours = new Intl.NumberFormat(lang, { minimumIntegerDigits: 2 });
  const dates = new Intl.DateTimeFormat(lang, {
    timeZone: "UTC",
    calendar: "gregory",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const percentages = new Intl.NumberFormat(lang, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  // Select the plural category with the raw value, then display local digits.
  const quantity = (count: number, one: string, other: string) =>
    plural(count, one, other, { number: numbers.format(count) });
  return {
    fmt: numbers.format,
    quantity,
    messages: (count: number) => quantity(count, "{number} message", "{number} messages"),
    percent: percentages.format,
    yearLabel: years.format,
    hourLabel: (h: number) => hours.format(h) + ":" + hours.format(0),
    date: (ms: number) => lang === "en"
      ? new Date(ms).toISOString().slice(0, 10)
      : dates.format(ms),
  };
}

export const exchanged = (n: number) => plural(n, "message exchanged", "messages exchanged");

// Canvas doesn't repaint when a web font finishes loading. Only wait for
// the scripts bundled by the language runtime, and allow offline fallback.
export function recapFont(lang: string) {
  if (!["ar", "ur", "hi", "bn"].includes(lang) || !document.fonts) return;
  const font = 'bold 46px "Loadout Script"';
  const text = t("Our chat in numbers");
  if (!document.fonts.check(font, text))
    return document.fonts.load(font, text).catch(() => undefined);
}

export function paint(
  c: HTMLCanvasElement,
  s: ReturnType<typeof stats>,
  color: string,
  lang: string,
) {
  c.width = 1080;
  c.height = 1350;
  const ctx = c.getContext("2d");
  if (!ctx) throw Error("Could not render the recap.");
  const { fmt, hourLabel } = formats(lang);
  const reverse = rtl();
  ctx.fillStyle = "#191728";
  ctx.fillRect(0, 0, 1080, 1350);
  // Mirror the text columns for RTL, keeping the hour axis chronological.
  function label(
    value: string,
    x: number,
    y: number,
    size: number,
    fill = "#fff",
    width = 936,
    latin = false,
  ) {
    if (!ctx) return;
    ctx.direction = reverse && !latin ? "rtl" : "ltr";
    ctx.textAlign = reverse ? "right" : "left";
    ctx.fillStyle = fill;
    const family = '"Loadout Script", Arial, system-ui, sans-serif';
    ctx.font = `bold ${size}px ${family}`;
    const measured = ctx.measureText(value).width;
    if (measured > width)
      ctx.font = `bold ${Math.floor(size * width / measured)}px ${family}`;
    ctx.fillText(value, reverse ? c.width - x : x, y, width);
  }
  label("CHAT REWIND", 72, 110, 32, color, 936, true);
  label(t("Our chat in numbers"), 72, 247, 85);
  label(fmt(s.total), 64, 480, 190, color);
  label(exchanged(s.total), 72, 552, 46);
  label(fmt(s.days.size), 72, 740, 96, "#fff", 446);
  label(plural(s.days.size, "active day", "active days"), 72, 800, 36, "#c8c4d8", 446);
  label(fmt(s.streak), 570, 740, 96, "#fff", 438);
  label(plural(s.streak, "day in a row", "days in a row"), 570, 800, 36, "#c8c4d8", 438);
  const peak = Math.max(...s.hours);
  s.hours.forEach((v, i) => {
    ctx.fillStyle = i === s.peak ? color : "#625777";
    const h = 8 + (180 * v) / peak;
    ctx.fillRect(72 + i * 39, 1100 - h, 29, h);
  });
  label(t("{time} · peak hour", { time: hourLabel(s.peak) }), 72, 1184, 44, color);
  label("chatrewind.deadlymind.com", 72, 1285, 28, "#cdc8db", 936, true);
}
