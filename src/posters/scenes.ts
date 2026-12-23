// The posters. Each one is a single idea drawn from the figures: nothing on them is ornament,
// every ray is a day, every dot a message, every ring one more day without a break.
import { dayOf, weekdayOf } from "@/engine/clock";
import type { Days, Findings, Part } from "@/engine/findings";
import { namedIn } from "@/engine/names";
import { type MediaKind, mediaKinds } from "@/engine/types";
import { plural, t } from "@/i18n";
import { fit, shorten, widthOf } from "./measure";
import { inkOn, paint, peopleColours, type Scheme, type SchemeName, schemes } from "./palette";
import * as say from "./say";
import { type Anchor, type Scene, Sheet, torn } from "./sheet";

export type Figures = Findings & { parts?: [Part, Part] };
export const formats = { story: 1920, portrait: 1350, square: 1080 } as const;
export type Format = keyof typeof formats;

/** What may be on a poster and how it looks. */
export type Look = {
  format: Format;
  names: boolean;
  words: boolean;
  dates: boolean;
  /** Names the visitor made up, written on the tape instead of "Member 3". */
  nicknames: Readonly<Record<number, string>>;
  /** Whether "ChatRewind" stands on the tape. */
  signed: boolean;
  rtl: boolean;
};

type Draw = (sheet: Sheet, figures: Figures, look: Look, scheme: Scheme) => void;
const edge = 72;
const inner = 1080 - 2 * edge;

export const whoIs = (figures: Pick<Figures, "people">, look: Pick<Look, "names" | "nicknames">, id: number): string => {
  const name = figures.people.find((person) => person.id === id)?.name;
  return look.names && name ? name : look.nicknames[id]?.trim() || t("Member {number}", { number: id + 1 });
};

/** Nothing that somebody should read on a phone is smaller than this. */
const readableSize = 26;

/** A name in print, or a strip of tape over it. `y` is the middle. Returns its width. */
function plate(sheet: Sheet, figures: Figures, look: Look, id: number, x: number, y: number, size: number, most: number, colour: string, anchor: Anchor = "start", tape?: string): number {
  const name = whoIs(figures, look, id);
  const least = Math.min(size, readableSize);
  if (!look.names) return sheet.tape(shorten(name, most - size * 1.2, least * 0.92, "text", 700), x, y, size * 0.92, most, anchor, tape, id % 2 ? 1.4 : -1.6);
  const short = shorten(name, most, least, "display");
  const letters = fit(short, most, size, "display");
  return sheet.text(short, x, y + letters * 0.35, { size: letters, face: "display", fill: colour, anchor, own: true });
}
/** A name inside a sentence, which has two lines at most. */
const inWords = (figures: Figures, look: Look, id: number): string => shorten(whoIs(figures, look, id), 22, 1, "text", 600);

const place = (sheet: Sheet) => (sheet.height > 1500 ? { top: 176, title: 86, foot: 96 } : sheet.height > 1200 ? { top: 84, title: 78, foot: 72 } : { top: 70, title: 68, foot: 58 });

/** The heading. Returns the line below it. */
function head(sheet: Sheet, text: string, scheme: Scheme): number {
  const { top, title } = place(sheet);
  return sheet.lines(text, edge, top + title * 0.76, inner, 2, { size: title, face: "display", fill: scheme.text }, 1.08) - title * 0.55;
}

/** Sums a long list down to a number of steps that can be told apart. */
export function bundle(list: readonly number[], most: number): number[] {
  if (list.length <= most) return [...list];
  const each = list.length / most;
  return Array.from({ length: most }, (_, index) => {
    let sum = 0;
    for (let at = Math.floor(index * each); at < Math.floor((index + 1) * each); at += 1) sum += list[at];
    return sum;
  });
}

/** For how many of the things it counts one mark on a poster stands. Only of a very large chat for more than one. */
export const marksFor = {
  total: ({ bars }: Pick<Figures, "bars">): number => (bars.size < 1 ? 1 : Math.ceil(bars.counts.length / 366)),
  streak: ({ streaks }: Pick<Figures, "streaks">): number => Math.ceil((streaks[0]?.days ?? 1) / 130),
  media: ({ mediaTotal, links }: Pick<Figures, "mediaTotal" | "links">): number => Math.max(1, Math.ceil((mediaTotal + links.total) / 700)),
};
/** Sums neighbours, always so many of them. */
const together = (list: readonly number[], each: number): number[] => Array.from({ length: Math.ceil(list.length / each) }, (_, index) => list.slice(index * each, (index + 1) * each).reduce((sum, count) => sum + count, 0));

/** The whole tape along the lower edge, with the place marked that the poster is about. Returns its upper edge. */
function foot(sheet: Sheet, figures: Figures, look: Look, scheme: Scheme, mark?: Days): number {
  const { foot: height } = place(sheet);
  const top = sheet.height - height;
  sheet.rect(0, top, 1080, height, scheme.tape);
  const sign = look.signed ? 266 : 0;
  const bars = bundle(figures.bars.counts, 122);
  const most = Math.max(1, ...bars);
  const from = edge;
  const room = 1080 - 2 * edge - sign;
  const step = room / bars.length;
  const where = (day: number) => from + (room * (day - figures.first)) / figures.perDay.length;
  const colour = scheme.ground === paint.tomato ? paint.butter : paint.tomato;
  let marked: readonly [number, number] = [0, 0];
  // A mark on the whole tape would say nothing.
  if (mark && (mark.first > figures.first || mark.last < figures.last)) {
    const left = where(mark.first);
    const width = Math.max(12, where(mark.last + 1) - left);
    marked = width === 12 ? [left - 6, left + 6] : [left, left + width];
    sheet.rect(marked[0], top, width, height, colour);
  }
  const tall = height * 0.6;
  const boxes = bars.map((count, index) => {
    const size = count ? Math.max(4, tall * Math.sqrt(count / most)) : 0;
    return [from + index * step + step * 0.2, top + height / 2 - size / 2, step * 0.6, size] as const;
  });
  const onMark = ([x, , width]: (typeof boxes)[number]) => x + width / 2 > marked[0] && x + width / 2 < marked[1];
  sheet.boxes(boxes.filter((box) => !onMark(box)), scheme.bars);
  // On the light yellow they are dark, as on the tape itself.
  sheet.boxes(boxes.filter(onMark), colour === paint.butter ? paint.navy : scheme.bars);
  if (look.signed) sheet.fixed("ChatRewind", 1080 - edge, top + height / 2 + 10, { size: 28, weight: 700, fill: scheme.bars, anchor: "end" });
  return top;
}

const total: Draw = (sheet, figures, look, scheme) => {
  let y = head(sheet, t("The whole tape"), scheme);
  const size = sheet.figure(say.number(figures.total), edge, y + 34, inner, sheet.height > 1500 ? 360 : 310, scheme.figure);
  y += 34 + size * 0.735;
  y = sheet.lines(plural(figures.total, "message", "messages"), edge, y + 112, inner, 1, { size: 74, face: "display", fill: scheme.text });
  const days = figures.perDay.length;
  const when = days === 1 ? say.date(figures.first, true) : t("{first} to {last}", { first: say.date(figures.first, true), last: say.date(figures.last, true) });
  y = sheet.lines(look.dates ? when : plural(days, "in {number} day", "in {number} days", { number: say.number(days) }), edge, y - 26, inner, 2, { size: 40, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme);
  // One ray for each day, from the first at the left to the last at the right. Of an evening only the
  // part between the first and the last message is drawn, not the hours around it.
  const { size: grain, counts } = figures.bars;
  const said = counts.map((count, index) => (count ? index : -1)).filter((index) => index >= 0);
  const rays = grain < 1 ? counts.slice(said[0], said[said.length - 1] + 1) : together(counts, marksFor.total(figures));
  // Measured against a loud day, not the loudest: one wild Sunday must not flatten the year.
  const loud = Math.max(1, [...rays].sort((a, b) => a - b)[Math.floor(rays.length * 0.95)]);
  const hub = 150;
  const reach = sheet.height * (sheet.height > 1500 ? 0.36 : sheet.height > 1200 ? 0.34 : 0.27);
  const half = Math.min(0.02, (Math.PI / rays.length) * 0.36);
  const d = rays
    .map((count, index) => {
      if (!count) return "";
      const angle = Math.PI * (1 + (index + 0.5) / rays.length);
      // No ray runs through the words above.
      const roof = (base - y + 4) / Math.abs(Math.sin(angle));
      const far = Math.min(roof, hub + 22 + reach * Math.min(1.5, 0.12 + 0.88 * Math.sqrt(count / loud)));
      const at = (radius: number, turn: number) => `${(540 + radius * Math.cos(angle + turn)).toFixed(1)} ${(base + radius * Math.sin(angle + turn)).toFixed(1)}`;
      return `M${at(hub + 22, -half)}L${at(far, -half)}L${at(far, half)}L${at(hub + 22, half)}z`;
    })
    .join("");
  sheet.path(d, scheme.loud);
  sheet.dome(540, base, hub, scheme.calm);
  sheet.dome(540, base, hub * 0.55, scheme.ground);
  // The teeth of the reel.
  for (const turn of [-150, -90, -30]) {
    const angle = (turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const point = (along: number, aside: number) => `${(540 + along * cos - aside * sin).toFixed(1)} ${(base + along * sin + aside * cos).toFixed(1)}`;
    sheet.path(`M${point(hub * 0.36, -13)}L${point(hub * 0.62, -13)}L${point(hub * 0.62, 13)}L${point(hub * 0.36, 13)}z`, scheme.calm);
  }
};

const hour: Draw = (sheet, figures, look, scheme) => {
  let y = head(sheet, t("The busiest hour"), scheme);
  const { at, total: count, minutes } = figures.hour;
  const size = sheet.figure(say.clock(at), edge, y + 34, inner, 330, scheme.figure);
  y += 34 + size * 0.735;
  y = sheet.lines(plural(count, "{number} message in sixty minutes", "{number} messages in sixty minutes", { number: say.number(count) }), edge, y + 66, inner, 2, { size: 46, fill: scheme.note });
  const day = dayOf(at);
  if (look.dates) y = sheet.lines(say.date(day, true), edge, y - 2, inner, 1, { size: 40, weight: 500, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme, { first: day, last: day });
  const room = base - y - 10;
  const most = Math.max(...minutes);
  const step = 1080 / 60;
  // Sixty minutes, sixty bars, from edge to edge.
  sheet.boxes(
    minutes.map((said, index) => [index * step + 2, base - (room * said) / most, step - 4, (room * said) / most] as const),
    scheme.loud,
  );
};

const day: Draw = (sheet, figures, look, scheme) => {
  let y = head(sheet, t("The loudest day"), scheme);
  const { day: when, total: count, order, each } = figures.day;
  const size = sheet.figure(say.number(count), edge, y + 34, inner, sheet.height > 1500 ? 380 : 290, scheme.figure);
  y += 34 + size * 0.735;
  y = sheet.lines(look.dates ? plural(count, "message on {date}", "messages on {date}", { date: say.date(when, true) }) : plural(count, "message in a single day", "messages in a single day"), edge, y + 64, inner, 2, { size: 46, fill: scheme.note });
  // Whoever wrote most that day comes first. When there are more people than colours, the last colour is for all others.
  const colours = peopleColours(scheme.ground);
  const wrote = new Map<number, number>();
  for (const who of order) wrote.set(who, (wrote.get(who) ?? 0) + 1);
  const ranks = new Map([...wrote].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([who], index) => [who, index]));
  const own = colours.length - 1;
  const key =
    ranks.size <= colours.length
      ? each > 1
        ? t("One dot for every {number} messages, one colour for each person", { number: each })
        : t("One dot for each message, one colour for each person")
      : each > 1
        ? t("One dot for every {number} messages. The {count} people who wrote most have a colour of their own.", { number: each, count: own })
        : t("One dot for each message. The {count} people who wrote most have a colour of their own.", { count: own });
  y = sheet.lines(key, edge, y - 6, inner, 2, { size: 32, weight: 500, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme, { first: when, last: when });
  dots(sheet, { top: y, bottom: base - 34, x: edge, width: inner }, order.length, (index) => colours[Math.min(own, ranks.get(order[index]) ?? own)]);
};

/** Fills a field with one dot after the other, row by row, as large as they fit. */
function dots(sheet: Sheet, { top, bottom, x, width }: { top: number; bottom: number; x: number; width: number }, count: number, colour: (index: number) => string): void {
  let columns = 1;
  while (Math.ceil(count / columns) * (width / columns) > bottom - top) columns += 1;
  const cell = width / columns;
  const rows = Math.ceil(count / columns);
  const from = bottom - rows * cell;
  const byColour = new Map<string, [number, number, number][]>();
  for (let index = 0; index < count; index += 1) {
    const list = byColour.get(colour(index)) ?? [];
    list.push([x + (index % columns) * cell + cell / 2, from + Math.floor(index / columns) * cell + cell / 2, cell * 0.4]);
    byColour.set(colour(index), list);
  }
  for (const [fill, list] of byColour) sheet.discs(list, fill);
}

const silence: Draw = (sheet, figures, look, scheme) => {
  const [gap] = figures.silences;
  const [from, to] = [dayOf(gap.from), dayOf(gap.to)];
  const base = foot(sheet, figures, look, scheme, { first: Math.min(from + 1, to), last: Math.max(from, to - 1) }) - 44;
  const seconds = (gap.to - gap.from) / 1000;
  const days = Math.floor(seconds / 86_400);
  const value = days >= 2 ? days : Math.round(seconds / 3600);
  const unit = days >= 2 ? plural(days, "day", "days") : plural(value, "hour", "hours");
  const wide = widthOf(String(value), "figure");
  /** The figure and its unit beside it. `line` is what both stand on. */
  const write = (size: number, line: number) => {
    sheet.text(String(value), edge, line, { size, face: "figure", fill: scheme.figure });
    const aside = edge + wide * size + 34;
    sheet.text(unit, aside, line, { size: fit(unit, 1080 - aside - edge, Math.min(120, size * 0.36), "display"), face: "display", fill: scheme.text });
  };
  const moment = (at: number) => `${say.date(dayOf(at))}, ${say.clock(at)}`;

  let y = head(sheet, t("The longest silence"), scheme) + 40;
  let around = Math.min(9, Math.max(3, Math.round((to - from) * 0.35)));
  // Between two busy weeks a silence of two days is a narrow gap. There the figure stands above the days, and not inside.
  const isNarrow = ((base - y) * (to - from - 1)) / (to - from + 1 + 2 * around) < 300;
  if (isNarrow) {
    const size = Math.min(sheet.height > 1500 ? 330 : 250, 640 / wide);
    write(size, y + size * 0.735);
    y += size * 0.735;
    if (look.dates) y = sheet.lines(t("{first} to {last}", { first: moment(gap.from), last: moment(gap.to) }), edge, y + 62, inner, 2, { size: 40, fill: scheme.note }) - 30;
    y += 30;
    around = Math.max(around, 5);
  }
  const rows = to - from + 1 + 2 * around;
  const step = (base - y) / rows;
  const near = (day: number) => figures.perDay[day - figures.first] ?? 0;
  const shown = Array.from({ length: rows }, (_, index) => near(from - around + index));
  const most = Math.max(1, ...shown);
  const bars = shown.map((count, index) => (count ? ([0, y + index * step + step * 0.16, 60 + 860 * Math.sqrt(count / most), Math.min(step * 0.68, 44)] as const) : undefined)).filter((bar) => bar !== undefined);
  sheet.boxes(sheet.rtl ? bars.map(([, top, w, h]) => [1080 - w, top, w, h] as const) : bars, scheme.calm);
  if (isNarrow) {
    // From the last word to the next one, to the minute: the rows are days.
    const at = (moment: number) => y + (moment / 86_400_000 - from + around) * step;
    sheet.rect(sheet.across(1080 - 40) - 16, at(gap.from), 32, at(gap.to) - at(gap.from), scheme.loud);
    return;
  }
  // The empty rows are the silence, drawn to scale. What there is to say about it stands inside.
  const top = y + (around + 1) * step;
  const bottom = y + (rows - around - 1) * step;
  const letters = Math.min(38, (bottom - top) * 0.09);
  if (look.dates) {
    sheet.text(moment(gap.from), edge, top + letters * 1.1, { size: letters, fill: scheme.note });
    sheet.text(moment(gap.to), edge, bottom - letters * 0.5, { size: letters, fill: scheme.note });
  }
  const room = bottom - top - (look.dates ? letters * 4.4 : 0);
  const size = Math.min(room * 1.24, 430, 640 / wide);
  write(size, top + (bottom - top) / 2 + size * 0.365);
};

const streak: Draw = (sheet, figures, look, scheme) => {
  const [run] = figures.streaks;
  let y = head(sheet, t("Days in a row"), scheme);
  if (look.dates) y = sheet.lines(t("{first} to {last}", { first: say.date(run.first), last: say.date(run.first + run.days - 1) }), edge, y + 50, inner, 1, { size: 46, fill: scheme.note });
  const each = marksFor.streak(figures);
  y = sheet.lines(each > 1 ? t("One ring for every {number} days.", { number: each }) : t("One ring for each day. The broad ones are Sundays."), edge, y + (look.dates ? -4 : 46), inner, 2, { size: 34, weight: 500, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme, { first: run.first, last: run.first + run.days - 1 });
  const radius = Math.min(500, (base - y - 20) / 2);
  const [cx, cy] = [540, y - 6 + (base - y) / 2];
  // A reel: one more winding of the tape for each day, thicker when more was said.
  const start = run.first - figures.first;
  const days = together(figures.perDay.slice(start, start + run.days), each);
  const most = Math.max(...days);
  const hub = radius * 0.4;
  const pitch = Math.min(30, (radius - hub) / days.length);
  sheet.disc(cx, cy, hub - 6, scheme.spot);
  days.forEach((count, index) => {
    const sunday = each === 1 && weekdayOf(run.first + index) === 6;
    sheet.ring(cx, cy, hub + (index + 0.5) * pitch, pitch * (sunday ? 0.95 : 0.2 + 0.35 * Math.sqrt(count / most)), sunday ? scheme.calm : scheme.loud);
  });
  if (hub + pitch * days.length < radius * 0.9) sheet.ring(cx, cy, radius - 4, 6, scheme.loud);
  const text = say.number(run.days);
  const size = Math.min(hub * 1.3, fit(text, hub * 1.66, 420, "figure"));
  sheet.text(text, sheet.rtl ? 1080 - cx : cx, cy + size * 0.365, { size, face: "figure", fill: paint.navy, anchor: "middle" });
};

/** Packs circles closely, the largest in the middle, into the proportions of a field. */
export function pack(sizes: readonly number[], shape: number): { x: number; y: number; r: number }[] {
  const placed: { x: number; y: number; r: number }[] = [];
  for (const r of sizes) {
    let best = { x: 0, y: 0, r };
    if (placed.length) {
      let nearest = Number.POSITIVE_INFINITY;
      for (const other of placed) {
        for (let turn = 0; turn < 72; turn += 1) {
          const angle = (turn / 72) * 2 * Math.PI + 0.4;
          const spot = { x: other.x + (other.r + r) * 1.03 * Math.cos(angle), y: other.y + (other.r + r) * 1.03 * Math.sin(angle), r };
          if (placed.some((one) => Math.hypot(one.x - spot.x, one.y - spot.y) < (one.r + r) * 1.02)) continue;
          // The far edge counts, measured in the proportions of the field.
          const far = Math.max(Math.abs(spot.x) + r, (Math.abs(spot.y) + r) / shape);
          if (far < nearest) {
            nearest = far;
            best = spot;
          }
        }
      }
    }
    placed.push(best);
  }
  return placed;
}

const starter: Draw = (sheet, figures, look, scheme) => {
  const people = [...figures.people].sort((a, b) => b.starts - a.starts || a.id - b.id).filter((person) => person.starts);
  const [first] = people;
  let y = head(sheet, t("Who starts talking"), scheme);
  y = sheet.lines(plural(first.starts, "{name} opened {number} of {total} conversations", "{name} opened {number} of {total} conversations", { number: say.number(first.starts), name: inWords(figures, look, first.id), total: say.number(figures.conversations) }), edge, y + 50, inner, 2, { size: 42, fill: scheme.note, own: look.names });
  const base = foot(sheet, figures, look, scheme);
  const shown = people.slice(0, 8);
  const [width, height] = [1080 - 80, base - y - 40];
  const circles = pack(
    shown.map((person) => Math.sqrt(person.starts)),
    height / width,
  );
  const box = { left: Math.min(...circles.map((c) => c.x - c.r)), right: Math.max(...circles.map((c) => c.x + c.r)), top: Math.min(...circles.map((c) => c.y - c.r)), bottom: Math.max(...circles.map((c) => c.y + c.r)) };
  const scale = Math.min(width / (box.right - box.left), height / (box.bottom - box.top));
  const [left, top] = [540 - ((box.left + box.right) / 2) * scale, y + 6 + height / 2 - ((box.top + box.bottom) / 2) * scale];
  const colours = [scheme.loud, scheme.calm, ...[paint.sky, paint.mint, paint.white, paint.butter, paint.navy, paint.tomato].filter((colour) => ![scheme.loud, scheme.calm, scheme.ground].includes(colour))];
  circles.forEach((circle, index) => {
    const [x, middle, r] = [left + circle.x * scale, top + circle.y * scale, circle.r * scale];
    const colour = colours[index % colours.length];
    const count = say.number(shown[index].starts);
    sheet.disc(x, middle, r, colour);
    // The corner that makes a speech bubble of it.
    sheet.path(`M${(x - r * 0.93).toFixed(1)} ${(middle + r * 0.95).toFixed(1)}L${(x - r * 0.99).toFixed(1)} ${(middle + r * 0.12).toFixed(1)}L${(x - r * 0.25).toFixed(1)} ${(middle + r * 0.968).toFixed(1)}z`, colour);
    const named = r > 96;
    const size = Math.min(r * 0.9, fit(count, r * 1.35, 400, "figure"));
    const own = sheet.rtl ? 1080 - x : x;
    sheet.text(count, own, middle + size * (named ? 0.2 : 0.365), { size, face: "figure", fill: inkOn(colour), anchor: "middle" });
    if (named) plate(sheet, figures, look, shown[index].id, own, middle + size * 0.2 + Math.max(44, r * 0.26), Math.max(26, Math.min(46, r * 0.16)), r * 1.4, inkOn(colour), "middle", colour === paint.butter ? paint.white : paint.butter);
  });
};

const first: Draw = (sheet, figures, look, scheme) => {
  const duo = figures.people.length === 2;
  const list = [...figures.people].sort((a, b) => (duo ? a.reply - b.reply : b.firsts - a.firsts) || a.id - b.id).filter((person) => (duo ? person.reply >= 0 : person.firsts)).slice(0, 6);
  const [winner] = list;
  let y = head(sheet, duo ? t("Quickest to answer") : t("First to answer"), scheme);
  const figure = duo ? say.shortLength(winner.reply) : say.percent(winner.firsts, figures.conversations);
  const size = sheet.figure(figure, edge, y + 34, inner, 270, scheme.figure);
  y += 34 + size * 0.735;
  const name = inWords(figures, look, winner.id);
  y = sheet.lines(duo ? t("is what {name} usually needs to write back", { name }) : t("of all conversations: {name} answered first", { name }), edge, y + 62, inner, 2, { size: 44, fill: scheme.note, own: look.names });
  const base = foot(sheet, figures, look, scheme);
  const top = y - 4;
  // A running track. The further along, the more often this person was first.
  sheet.rect(0, top, 1080, base - top, scheme.loud);
  const lane = (base - top) / list.length;
  const goal = 1080 - 96;
  const check = Math.min(30, lane / 4);
  for (let row = 0; top + row * check < base - 1; row += 1) {
    for (let column = 0; column < 2; column += 1) sheet.rect(sheet.rtl ? 1080 - goal - (column + 1) * check : goal + column * check, top + row * check, check, Math.min(check, base - top - row * check), (row + column) % 2 ? paint.white : paint.navy);
  }
  const best = duo ? winner.reply : winner.firsts;
  list.forEach((person, index) => {
    const middle = top + (index + 0.5) * lane;
    if (index) sheet.rect(0, top + index * lane - 2, 1080, 4, paint.white);
    const letters = Math.min(44, lane * 0.36);
    const start = edge * 0.7;
    const length = plate(sheet, figures, look, person.id, start, middle, letters, 330, paint.white, "start", paint.butter);
    const near = start + length + 26;
    const radius = Math.min(34, lane * 0.27);
    const share = duo ? (person.reply ? Math.min(1, Math.max(0.12, best / person.reply)) : 1) : person.firsts / best;
    const runner = near + radius + (goal - radius - 14 - near - radius) * share;
    sheet.rect(sheet.rtl ? 1080 - runner : near, middle - 5, runner - near, 10, paint.white);
    sheet.disc(sheet.across(runner), middle, radius, paint.white);
    if (person.reply < 0) return;
    const time = say.shortLength(person.reply);
    const long = widthOf(time, "text", 700) * 32;
    const inside = runner - near > long + radius + 40;
    sheet.text(time, inside ? runner - radius - 16 : runner + radius + 16, inside ? middle - 16 : middle + 11, { size: 32, weight: 700, fill: paint.white, anchor: inside ? "end" : "start" });
  });
};

const share: Draw = (sheet, figures, look, scheme) => {
  const y = head(sheet, t("Who wrote how much"), scheme) + 26;
  const several = figures.people.length > 7;
  const list = several ? figures.people.slice(0, 6) : figures.people;
  const others = figures.people.slice(list.length);
  const counts = [...list.map((person) => person.messages), ...(several ? [others.reduce((sum, person) => sum + person.messages, 0)] : [])];
  const colours = [paint.tomato, paint.navy, paint.sky, paint.butter, paint.mint, paint.white].filter((colour) => colour !== scheme.ground);
  const room = foot(sheet, figures, look, scheme) - y;
  const least = room * 0.062;
  const free = room - least * counts.length;
  let top = y;
  counts.forEach((count, index) => {
    const height = least + (free * count) / figures.total;
    let colour = colours[index % colours.length];
    if (index === counts.length - 1 && index % colours.length === 0 && index) colour = colours[2];
    const ink = inkOn(colour);
    sheet.rect(0, top, 1080, height + 1, colour);
    const middle = top + height / 2;
    const size = Math.min(height * 0.78, 210);
    const text = say.percent(count, figures.total);
    const long = sheet.text(text, 1080 - edge, middle + size * 0.365, { size, face: "figure", fill: ink, anchor: "end" });
    const letters = Math.min(58, height * 0.44);
    if (list[index]) plate(sheet, figures, look, list[index].id, edge, middle, letters, inner - long - 40, ink, "start", colour === paint.butter ? paint.white : paint.butter);
    else sheet.text(plural(others.length, "{number} other", "{number} others", { number: say.number(others.length) }), edge, middle + letters * 0.35, { size: letters, weight: 700, fill: ink });
    top += height;
  });
};

const week: Draw = (sheet, figures, look, scheme) => {
  let peak = { weekday: 0, hour: 0, count: 0 };
  figures.week.forEach((row, weekday) => {
    row.forEach((count, at) => {
      if (count > peak.count) peak = { weekday, hour: at, count };
    });
  });
  let y = head(sheet, t("The usual hour"), scheme);
  const name = say.weekday(peak.weekday);
  const big = fit(name, inner, 210, "display");
  sheet.text(name, edge, y + 40 + big * 0.74, { size: big, face: "display", fill: scheme.figure });
  y += 40 + big * 0.95;
  sheet.text(say.hour(peak.hour), edge, y + 84, { size: 112, face: "figure", fill: scheme.figure });
  const beside = edge + widthOf(say.hour(peak.hour), "figure") * 112 + 34;
  sheet.lines(plural(peak.count, "{number} message in this hour alone", "{number} messages in this hour alone", { number: say.number(peak.count) }), beside, y + 42, 1080 - edge - beside, 2, { size: 38, fill: scheme.note }, 1.2);
  y += 84;
  const base = foot(sheet, figures, look, scheme) - 74;
  const top = y + 56;
  const step = (base - top) / 24;
  const column = inner / 7;
  const most = Math.max(1, peak.count);
  // Seven days side by side, midnight at the top. The wider, the more was said.
  const bars: [number, number, number, number][] = [];
  figures.week.forEach((row, weekday) => {
    const middle = edge + (weekday + 0.5) * column;
    row.forEach((count, at) => {
      const width = count ? Math.max(8, column * 0.96 * Math.sqrt(count / most)) : 0;
      const bar: [number, number, number, number] = [middle - width / 2, top + at * step, width, step * 0.8];
      if (weekday === peak.weekday && at === peak.hour) sheet.rect(...bar, scheme.loud);
      else bars.push(bar);
    });
    const letters = say.weekday(weekday, "short");
    sheet.fixed(letters, middle, base + 46, { size: fit(letters, column - 12, 34, "text", 700), weight: 700, fill: scheme.note, anchor: "middle" });
  });
  sheet.boxes(bars, scheme.calm);
  for (const at of [0, 6, 12, 18]) sheet.fixed(String(at), 22, top + at * step + step * 0.72, { size: 26, fill: scheme.note });
};

const star = (x: number, y: number, r: number): string => {
  const waist = r * 0.3;
  return `M${x.toFixed(1)} ${(y - r).toFixed(1)}L${(x + waist).toFixed(1)} ${(y - waist).toFixed(1)}L${(x + r).toFixed(1)} ${y.toFixed(1)}L${(x + waist).toFixed(1)} ${(y + waist).toFixed(1)}L${x.toFixed(1)} ${(y + r).toFixed(1)}L${(x - waist).toFixed(1)} ${(y + waist).toFixed(1)}L${(x - r).toFixed(1)} ${y.toFixed(1)}L${(x - waist).toFixed(1)} ${(y - waist).toFixed(1)}z`;
};

const night: Draw = (sheet, figures, look, scheme) => {
  const owl = [...figures.people].sort((a, b) => b.nights - a.nights || a.id - b.id)[0];
  let y = head(sheet, t("After midnight"), scheme);
  const size = sheet.figure(say.number(figures.nights.total), edge, y + 34, inner, sheet.height > 1500 ? 380 : 290, scheme.figure);
  y += 34 + size * 0.735;
  y = sheet.lines(plural(figures.nights.total, "message between midnight and five", "messages between midnight and five"), edge, y + 64, inner, 2, { size: 46, fill: scheme.note });
  if (owl) y = sheet.lines(t("{number} of them from {name}", { number: say.number(owl.nights), name: inWords(figures, look, owl.id) }), edge, y - 4, inner, 1, { size: 40, weight: 500, fill: scheme.note, own: look.names });
  const base = foot(sheet, figures, look, scheme);
  const floor = base - 64;
  // A crescent, and one star for each message at the minute it was sent.
  const moon = { x: sheet.across(1080 - 190), y: y + (floor - y) * 0.36, r: Math.min(190, (floor - y) * 0.36) };
  const bite = moon.r * 0.82;
  const cut = sheet.rtl ? 1 : -1;
  const [top, field] = [y + 14, floor - y - 40];
  const stars = figures.nights.minutes.map((minute, index) => {
    const x = edge + (inner * (minute + ((index * 0.37) % 1))) / 300;
    // The golden ratio spreads them evenly without a pattern. None is lost behind the moon.
    let part = (index * 0.618_033_99) % 1;
    for (let tries = 0; tries < 12 && Math.hypot(x - moon.x, top + field * part - moon.y) < moon.r + 16; tries += 1) part = (part + 0.381_966) % 1;
    return star(x, top + field * part, 7 + ((index * 7) % 10));
  });
  sheet.disc(moon.x, moon.y, moon.r, scheme.loud);
  sheet.disc(moon.x + cut * moon.r * 0.42, moon.y - moon.r * 0.18, bite, scheme.ground);
  sheet.path(stars.join(""), scheme.note);
  for (let at = 0; at <= 5; at += 1) sheet.fixed(say.hour(at), edge + (inner * at) / 5, base - 22, { size: 28, fill: scheme.note, anchor: at === 0 ? "start" : at === 5 ? "end" : "middle" });
};

const words: Draw = (sheet, figures, look, scheme) => {
  const { spans, top: common } = figures.words;
  const best = spans.reduce((most, span) => (span.messages > most.messages ? span : most), spans[0]);
  let y = head(sheet, best.unit === "month" ? t("The word of the month") : best.unit === "quarter" ? t("The word of the quarter") : t("The word of the year"), scheme);
  const big = look.words ? fit(best.word, inner, sheet.height > 1500 ? 400 : 300, "display") : 240;
  if (look.words) sheet.text(best.word, edge, y + 30 + big * 0.8, { size: big, face: "display", fill: scheme.figure, own: true });
  else sheet.path(torn(sheet.across(edge + 330), y + 30 + big * 0.52, 660, big * 0.8, -1.4), paint.butter);
  y += 30 + big * 1.08;
  y = sheet.lines(plural(best.messages, "{span}: in {number} message", "{span}: in {number} messages", { span: say.span(best), number: say.number(best.messages) }), edge, y + 40, inner, 2, { size: 44, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme, best) - 26;
  // Where one month is all there is, the words that follow stand in place of the other months.
  const rest =
    spans.length > 1
      ? spans.filter((span) => span !== best).slice(-12).map((span) => ({ when: span.unit === "month" ? say.month(span.first, "short") : say.span(span), word: span.word }))
      : common.filter(([word]) => word !== best.word).slice(0, 5).map(([word, count]) => ({ when: say.number(count), word }));
  const columns = sheet.height > 1500 || rest.length < 6 ? 1 : 2;
  const rows = Math.ceil(rest.length / columns);
  const step = Math.min(columns === 1 ? 280 : 108, (base - y) / Math.max(1, rows));
  // A short list stands at the foot of the paper, and the room above it is left to the large word.
  const top = base - rows * step;
  const width = (inner - (columns - 1) * 40) / columns;
  rest.forEach(({ when, word }, index) => {
    const x = edge + Math.floor(index / rows) * (width + 40);
    const line = top + (index % rows) * step + step * (step > 108 ? 0.62 : 0.7);
    // The fewer there are, the larger they stand.
    const grown = Math.min(1.5, Math.max(1, step / 130));
    const aside = (best.unit === "month" ? 104 : best.unit === "quarter" ? 180 : 110) * grown;
    sheet.text(when, x, line, { size: fit(when, aside - 12, 34 * grown, "text", 600), fill: scheme.note });
    if (!look.words) {
      sheet.path(torn(sheet.across(x + aside + 122), line - step * 0.2, 244, step * 0.6, index % 2 ? 1.2 : -1.2), paint.butter);
      return;
    }
    const size = fit(word, width - aside, Math.min(columns === 1 ? 172 : 58, step * 0.72), "display");
    sheet.text(word, x + aside, line, { size, face: "display", fill: scheme.text, own: true });
  });
};

const emoji: Draw = (sheet, figures, look, scheme) => {
  const [[mark, count], ...rest] = figures.emoji.top;
  let y = head(sheet, t("The favourite emoji"), scheme);
  const size = sheet.figure(say.number(count), edge, y + 34, inner * 0.8, sheet.height > 1500 ? 300 : 230, scheme.figure);
  y += 34 + size * 0.735;
  y = sheet.lines(plural(count, "time, out of {total} emoji in all", "times, out of {total} emoji in all", { total: say.number(figures.emoji.total), number: say.number(count) }), edge, y + 60, inner, 2, { size: 44, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme);
  const row = rest.slice(0, 5);
  const shelf = row.length ? 178 : 0;
  const room = base - y - shelf;
  const radius = Math.min(456, room * 0.5 - 4);
  sheet.disc(540, y + room / 2 - 8, radius, scheme.spot);
  sheet.fixed(mark, 540, y + room / 2 - 8 + radius * 0.5, { size: radius * 1.42, face: "emoji", fill: scheme.text, anchor: "middle" });
  // The runners-up, each with its number below it, so that a long number has the whole column.
  row.forEach(([other, times], index) => {
    const x = edge + (inner * (index + 0.5)) / row.length;
    sheet.fixed(other, x, base - shelf + 68, { size: 66, face: "emoji", fill: scheme.text, anchor: "middle" });
    const number = say.number(times);
    sheet.text(number, sheet.across(x), base - 46, { size: fit(number, inner / row.length - 20, 44, "figure"), face: "figure", fill: scheme.text, anchor: "middle" });
  });
};

type Sent = MediaKind | "link";
/** One simple shape for each kind of thing that can be sent, in a box around the given middle. */
function sign(kind: Sent, x: number, y: number, r: number): string {
  const box = (left: number, top: number, w: number, h: number) => `M${(x + left * r).toFixed(1)} ${(y + top * r).toFixed(1)}h${(w * r).toFixed(1)}v${(h * r).toFixed(1)}h${(-w * r).toFixed(1)}z`;
  const round = (radius: number) => `M${(x - radius).toFixed(1)} ${y.toFixed(1)}a${radius.toFixed(1)} ${radius.toFixed(1)} 0 1 0 ${(2 * radius).toFixed(1)} 0a${radius.toFixed(1)} ${radius.toFixed(1)} 0 1 0 ${(-2 * radius).toFixed(1)} 0z`;
  if (kind === "photo") return box(-0.9, -0.9, 1.8, 1.8);
  if (kind === "video") return `M${(x - 0.8 * r).toFixed(1)} ${(y - 0.95 * r).toFixed(1)}L${(x + 0.95 * r).toFixed(1)} ${y.toFixed(1)}L${(x - 0.8 * r).toFixed(1)} ${(y + 0.95 * r).toFixed(1)}z`;
  if (kind === "voice") return box(-0.9, -0.35, 0.36, 0.7) + box(-0.4, -0.9, 0.36, 1.8) + box(0.1, -0.55, 0.36, 1.1) + box(0.6, -0.2, 0.36, 0.4);
  if (kind === "sticker") return round(0.95 * r);
  if (kind === "gif") return box(-0.9, -0.9, 0.82, 1.8) + box(0.08, -0.9, 0.82, 1.8);
  if (kind === "file") return `M${(x - 0.75 * r).toFixed(1)} ${(y - 0.95 * r).toFixed(1)}h${(0.85 * r).toFixed(1)}l${(0.65 * r).toFixed(1)} ${(0.65 * r).toFixed(1)}v${(1.25 * r).toFixed(1)}h${(-1.5 * r).toFixed(1)}z`;
  if (kind === "media") return `M${x.toFixed(1)} ${(y - r).toFixed(1)}l${r.toFixed(1)} ${r.toFixed(1)}l${(-r).toFixed(1)} ${r.toFixed(1)}l${(-r).toFixed(1)} ${(-r).toFixed(1)}z`;
  return round(0.95 * r) + `M${(x + 0.45 * r).toFixed(1)} ${y.toFixed(1)}a${(0.45 * r).toFixed(1)} ${(0.45 * r).toFixed(1)} 0 1 1 ${(-0.9 * r).toFixed(1)} 0a${(0.45 * r).toFixed(1)} ${(0.45 * r).toFixed(1)} 0 1 1 ${(0.9 * r).toFixed(1)} 0z`;
}

/** "246 photos" and so on, for the posters and the tables. */
export function countOf(kind: Sent, count: number): string {
  const values = { number: say.number(count) };
  if (kind === "photo") return plural(count, "{number} photo", "{number} photos", values);
  if (kind === "video") return plural(count, "{number} video", "{number} videos", values);
  if (kind === "voice") return plural(count, "{number} voice message", "{number} voice messages", values);
  if (kind === "sticker") return plural(count, "{number} sticker", "{number} stickers", values);
  if (kind === "gif") return plural(count, "{number} GIF", "{number} GIFs", values);
  if (kind === "file") return plural(count, "{number} file", "{number} files", values);
  if (kind === "link") return plural(count, "{number} link", "{number} links", values);
  return plural(count, "{number} attachment", "{number} attachments", values);
}

const media: Draw = (sheet, figures, look, scheme) => {
  const kinds = ([...mediaKinds, "link"] as const).map((kind) => ({ kind, count: kind === "link" ? figures.links.total : figures.media[kind] })).filter((one) => one.count);
  const sum = kinds.reduce((all, one) => all + one.count, 0);
  let y = head(sheet, t("Sent without words"), scheme);
  const size = sheet.figure(say.number(sum), edge, y + 34, inner, 270, scheme.figure);
  y += 34 + size * 0.735 + 62;
  // The kinds and how many of each, two to a line.
  kinds.slice(0, 6).forEach(({ kind, count }, index) => {
    const x = edge + (index % 2) * (inner / 2);
    const line = y + Math.floor(index / 2) * 62;
    sheet.path(sign(kind, sheet.across(x + 20), line - 14, 18), index % 2 ? scheme.calm : scheme.loud);
    const text = countOf(kind, count);
    sheet.text(text, x + 56, line, { size: fit(text, inner / 2 - 76, 40, "text", 600), fill: scheme.note });
  });
  y += Math.ceil(Math.min(6, kinds.length) / 2) * 62 - 20;
  const base = foot(sheet, figures, look, scheme) - 30;
  const each = marksFor.media(figures);
  const list = kinds.flatMap(({ kind, count }, index) => Array.from({ length: Math.max(1, Math.round(count / each)) }, () => ({ kind, colour: index % 2 ? scheme.calm : scheme.loud })));
  let columns = 1;
  while (Math.ceil(list.length / columns) * (inner / columns) > base - y) columns += 1;
  const cell = inner / columns;
  const top = base - Math.ceil(list.length / columns) * cell;
  const byColour = new Map<string, string[]>();
  list.forEach(({ kind, colour }, index) => {
    const d = sign(kind, edge + (index % columns) * cell + cell / 2, top + Math.floor(index / columns) * cell + cell / 2, cell * 0.39);
    byColour.set(colour, [...(byColour.get(colour) ?? []), d]);
  });
  for (const [colour, d] of byColour) sheet.path(d.join(""), colour);
};

const versus: Draw = (sheet, figures, look) => {
  const parts = figures.parts;
  if (!parts) return;
  const sum = Math.max(1, parts[0].total + parts[1].total);
  const { top: margin } = place(sheet);
  // The line between the two stands where their shares of all messages meet.
  const [, second] = parts;
  const base = foot(sheet, figures, look, schemes.sky, second.first >= figures.first && second.last <= figures.last ? second : undefined);
  const middle = base * Math.min(0.56, Math.max(0.44, parts[0].total / sum));
  const every = [...parts[0].days, ...parts[1].days].sort((a, b) => a - b);
  const most = Math.max(1, every[Math.floor(every.length * 0.97)]);
  const fields = [
    { part: parts[0], top: 0, bottom: middle, ground: paint.tomato, ink: paint.white, note: schemes.tomato.note, bars: paint.butter },
    { part: second, top: middle, bottom: base, ground: paint.sky, ink: paint.navy, note: paint.navy, bars: paint.navy },
  ];
  const tall = base * 0.085;
  fields.forEach(({ part, top, bottom, ground, ink, note, bars }, index) => {
    sheet.rect(0, top, 1080, bottom - top, ground);
    // The days of both parts, back to back.
    const days = bundle(part.days, 120);
    const loud = most * Math.max(1, part.days.length / 120);
    const step = 1080 / days.length;
    sheet.boxes(
      days.map((count, at) => {
        const size = tall * Math.min(1, count / loud);
        return [at * step + step * 0.14, index ? middle : middle - size, step * 0.72, size] as const;
      }),
      bars,
    );
    const start = index ? top + tall + 44 : margin;
    const end = index ? bottom - margin * 0.55 : bottom - tall - 40;
    const title = look.dates ? say.stretch(part, say.yearOf(parts[0].first) !== say.yearOf(parts[1].last)) : index ? t("The second part") : t("The first part");
    const y = sheet.lines(title, edge, start + 36, inner, 1, { size: 52, face: "display", fill: ink }, 1.1) - 40;
    const facts = [
      t("{number} a day", { number: say.number(part.perDay, part.perDay >= 10 ? 0 : 1) }),
      t("Loudest at {time}", { time: say.hour(part.hour) }),
      ...(part.reply > 0 ? [t("Answers after {time}", { time: say.length(part.reply) })] : part.reply ? [] : [t("Answers within a minute")]),
      look.words && part.word ? t("Word: {word}", { word: part.word }) : plural(part.silent, "{number} silent day", "{number} silent days", { number: say.number(part.silent) }),
    ];
    const line = Math.min(56, (end - y) * 0.16);
    const rows = Math.ceil(facts.length / 2);
    const room = end - y - rows * line;
    // A comma hangs below the line, and must not run into the facts.
    const size = Math.min(room, fit(say.number(part.total), inner, 330, "figure"));
    sheet.figure(say.number(part.total), edge, y + Math.max(0, (room - size * 0.735) * 0.55), inner, size, ink);
    facts.forEach((fact, at) => {
      sheet.text(fact, edge + (at % 2) * (inner / 2), end - (rows - 1 - Math.floor(at / 2)) * line, { size: Math.min(line * 0.74, fit(fact, inner / 2 - 36, 40, "text", 600)), fill: note, own: look.words && at === facts.length - 1 });
    });
  });
};

export const trackIds = ["total", "hour", "day", "silence", "streak", "first", "starter", "share", "week", "night", "emoji", "words", "media", "versus"] as const;
export type TrackId = (typeof trackIds)[number];
const draws: Record<TrackId, Draw> = { total, hour, day, silence, streak, first, starter, share, week, night, emoji, words, media, versus };

/** Any other day, for whoever stops the tape between the good parts. */
export function drawDay(figures: Figures, look: Look, day: number): Scene {
  const scheme = schemes.white;
  const sheet = new Sheet(formats[look.format], scheme.ground, look.rtl);
  const count = figures.perDay[day - figures.first] ?? 0;
  let y = head(sheet, say.weekday(weekdayOf(day)), scheme);
  const size = sheet.figure(String(new Date(day * 86_400_000).getUTCDate()), edge, y + 40, inner, sheet.height > 1200 ? 420 : 320, paint.navy);
  y += 40 + size * 0.735;
  y = sheet.lines(`${say.month(day)} ${say.yearOf(day)}`, edge, y + 100, inner, 1, { size: 74, face: "display", fill: scheme.text });
  y = sheet.lines(count ? plural(count, "{number} message", "{number} messages", { number: say.number(count) }) : t("Nobody said a word."), edge, y - 20, inner, 1, { size: 46, fill: scheme.note });
  const base = foot(sheet, figures, look, scheme, { first: day, last: day });
  if (count) dots(sheet, { top: Math.max(y, base - 34 - Math.ceil(count / 12) * (inner / 12)), bottom: base - 34, x: edge, width: inner }, count, () => paint.navy);
  return sheet.done();
}

export function draw(track: TrackId, figures: Figures, look: Look, colour: SchemeName): Scene {
  const scheme = schemes[colour];
  const sheet = new Sheet(formats[look.format], scheme.ground, look.rtl);
  draws[track](sheet, figures, look, scheme);
  return sheet.done();
}

const textsOf = (scenes: readonly Scene[]): string[] => scenes.flatMap((scene) => scene.shapes.flatMap((shape) => (shape.s === "text" ? [shape.text] : [])));

/**
 * Looks through everything that is written on some posters for names and words of the chat. This is
 * a check of the finished drawing, not of the switches that led to it. The same posters with
 * everything covered are the measure: "May" on them is a month and not a person.
 */
export function readable(scenes: readonly Scene[], covered: readonly Scene[], figures: Figures): { names: number; words: number } {
  const [all, plain] = [textsOf(scenes), textsOf(covered)];
  const known = new Set(plain);
  const count = (texts: readonly string[], pattern: RegExp) => texts.reduce((sum, text) => sum + (text.match(pattern)?.length ?? 0), 0);
  const stands = (word: string) => {
    if (!all.some((text) => text.includes(word))) return false;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
    return count(all, pattern) > count(plain, pattern);
  };
  const words = new Set([...figures.words.spans.map((span) => span.word), ...figures.words.top.map(([word]) => word), ...(figures.parts ?? []).flatMap((part) => part.word ?? [])]);
  // A nickname can give somebody away as well, and a long name is cut.
  return { names: namedIn(all.filter((text) => !known.has(text)), figures.people).size, words: [...words].filter(stands).length };
}
