// What is on the tape: every poster with its title, what exactly it counts, where on the tape
// it belongs, the figures behind it, and the reason when there is nothing to show.
import { DAY, dayOf } from "@/engine/clock";
import { holdsName } from "@/engine/names";
import { type Kind, mediaKinds } from "@/engine/types";
import { plural, t } from "@/i18n";
import type { SchemeName } from "./palette";
import * as say from "./say";
import { countOf, type Figures, type Look, marksFor, type TrackId, trackIds, whoIs } from "./scenes";

type View = Pick<Look, "names" | "nicknames" | "words" | "dates">;
/** `group` is a heading above this row and those after it. */
export type Row = { name: string; value: string; share?: number; group?: string };
type Track = {
  title: (figures: Figures) => string;
  /** What is counted, in one or two sentences. */
  means: (figures: Figures) => string;
  colour: SchemeName;
  /** The day at which the tape stops for it. */
  at: (figures: Figures) => number;
  /** Whether it belongs to exactly that day, or only somewhere near it. */
  exact?: boolean;
  /** Why there is nothing to show. */
  missing?: (figures: Figures, view: View) => string | undefined;
  /** The figure alone, for a list. */
  brief: (figures: Figures, view: View) => string;
  /** The poster in one sentence. */
  says: (figures: Figures, view: View) => string;
  rows: (figures: Figures, view: View) => Row[];
};

const person = (figures: Figures, view: View, id: number) => whoIs(figures, view, id);
const share = (rows: Row[], sizes: number[]): Row[] => {
  const most = Math.max(1, ...sizes);
  return rows.map((row, index) => ({ ...row, share: sizes[index] / most }));
};
const people = (figures: Figures, view: View, count: (one: Figures["people"][number]) => number, text: (one: Figures["people"][number]) => string = (one) => say.number(count(one))): Row[] => {
  const list = [...figures.people].filter((one) => count(one) > 0).sort((a, b) => count(b) - count(a) || a.id - b.id);
  return share(
    list.map((one) => ({ name: person(figures, view, one.id), value: text(one) })),
    list.map(count),
  );
};
const under = (group: string, rows: Row[]): Row[] => rows.map((row, index) => (index ? row : { ...row, group }));
const alone = (figures: Figures) => (figures.people.length < 2 ? t("This needs at least two people.") : undefined);
const gapDays = (gap: { from: number; to: number }) => (gap.to - gap.from) / 1000;

export const tracks: Record<TrackId, Track> = {
  total: {
    title: () => t("The whole tape"),
    means: (figures) => {
      const each = marksFor.total(figures);
      return figures.bars.size < 1
        ? t("Every message in this period, from the first at the left to the last at the right. Calls and deleted messages count as well, notices such as “Ada joined” do not.")
        : each > 1
          ? t("Every message in this period, one ray for every {number} days. Calls and deleted messages count as well, notices such as “Ada joined” do not.", { number: each })
          : t("Every message in this period, one ray for each day. Calls and deleted messages count as well, notices such as “Ada joined” do not.");
    },
    colour: "tomato",
    at: (figures) => figures.last,
    exact: true,
    brief: (figures) => say.number(figures.total),
    says: (figures) => plural(figures.total, "{number} message", "{number} messages", { number: say.number(figures.total) }),
    rows: (figures) => [
      { name: t("Messages"), value: say.number(figures.total) },
      { name: t("Messages per day"), value: say.number(figures.total / figures.perDay.length, 1) },
      { name: t("Days with messages"), value: t("{number} of {total}", { number: say.number(figures.activeDays), total: say.number(figures.perDay.length) }) },
      { name: t("Words"), value: say.number(figures.words.total) },
      { name: t("Conversations"), value: say.number(figures.conversations) },
      { name: t("People"), value: say.number(figures.people.length) },
    ],
  },
  hour: {
    title: () => t("The busiest hour"),
    means: () => t("The single hour with the most messages, from full hour to full hour. Each bar is one minute."),
    colour: "butter",
    at: (figures) => dayOf(figures.hour.at),
    exact: true,
    brief: (figures) => say.clock(figures.hour.at),
    says: (figures) => plural(figures.hour.total, "{time}: {number} message in sixty minutes", "{time}: {number} messages in sixty minutes", { time: say.clock(figures.hour.at), number: say.number(figures.hour.total) }),
    rows: (figures, view) => [
      ...(view.dates ? [{ name: t("Day"), value: say.date(dayOf(figures.hour.at), true) }] : []),
      { name: t("Hour"), value: `${say.clock(figures.hour.at)}–${say.clock(figures.hour.at + 3_600_000)}` },
      { name: t("Messages"), value: say.number(figures.hour.total) },
      { name: t("Fullest minute"), value: say.number(Math.max(...figures.hour.minutes)) },
      { name: t("Minutes without a message"), value: say.number(figures.hour.minutes.filter((count) => !count).length) },
    ],
  },
  day: {
    title: () => t("The loudest day"),
    means: ({ day: { each } }) => (each > 1 ? t("The day with the most messages. Each dot stands for {number} of them, in the order in which they were written.", { number: each }) : t("The day with the most messages. Each dot is one message, in the order in which they were written.")),
    colour: "navy",
    at: (figures) => figures.day.day,
    exact: true,
    brief: (figures) => say.number(figures.day.total),
    says: (figures) => plural(figures.day.total, "{number} message in a single day", "{number} messages in a single day", { number: say.number(figures.day.total) }),
    rows: (figures, view) => {
      const list = figures.perDay
        .map((count, index) => ({ day: figures.first + index, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8)
        .filter(({ count }) => count);
      return share(
        list.map(({ day, count }, index) => ({ name: view.dates ? say.date(day, true) : t("Place {number}", { number: index + 1 }), value: say.number(count) })),
        list.map(({ count }) => count),
      );
    },
  },
  silence: {
    title: () => t("The longest silence"),
    means: () => t("The longest time between two messages. Each row is a day; the empty rows are the silence."),
    colour: "white",
    at: (figures) => (figures.silences[0] ? Math.floor((dayOf(figures.silences[0].from) + dayOf(figures.silences[0].to)) / 2) : figures.first),
    exact: true,
    missing: (figures) => (figures.silences[0] && gapDays(figures.silences[0]) >= 86_400 ? undefined : t("There was never a whole day of silence.")),
    brief: (figures) => say.length(gapDays(figures.silences[0])),
    says: (figures) => t("{time} without a word", { time: say.length(gapDays(figures.silences[0])) }),
    rows: (figures, view) =>
      share(
        figures.silences.map((gap) => ({ name: view.dates ? t("until {date}, ended by {name}", { date: say.shortDate(dayOf(gap.to), true), name: person(figures, view, gap.who) }) : t("ended by {name}", { name: person(figures, view, gap.who) }), value: say.length(gapDays(gap)) })),
        figures.silences.map(gapDays),
      ),
  },
  streak: {
    title: () => t("Days in a row"),
    means: () => t("The longest run of days on which somebody wrote something."),
    colour: "mint",
    at: (figures) => (figures.streaks[0] ? figures.streaks[0].first + figures.streaks[0].days - 1 : figures.first),
    exact: true,
    missing: (figures) => ((figures.streaks[0]?.days ?? 0) > 1 ? undefined : t("There were never two days in a row.")),
    brief: (figures) => plural(figures.streaks[0].days, "{number} day", "{number} days", { number: say.number(figures.streaks[0].days) }),
    says: (figures) => plural(figures.streaks[0].days, "{number} day in a row", "{number} days in a row", { number: say.number(figures.streaks[0].days) }),
    rows: (figures, view) =>
      share(
        figures.streaks.map((run, index) => ({ name: view.dates ? t("{first} to {last}", { first: say.shortDate(run.first, true), last: say.shortDate(run.first + run.days - 1, true) }) : t("Place {number}", { number: index + 1 }), value: plural(run.days, "{number} day", "{number} days", { number: say.number(run.days) }) })),
        figures.streaks.map((run) => run.days),
      ),
  },
  first: {
    title: (figures) => (figures.people.length === 2 ? t("Quickest to answer") : t("First to answer")),
    means: () => t("After eight hours of silence a new conversation begins. This is who answers first, and how long everybody usually takes to answer somebody else: half of their answers came faster."),
    colour: "sky",
    at: (figures) => figures.places.first,
    missing: (figures) => alone(figures) ?? (figures.people.length === 2 ? (figures.people.some((one) => one.reply >= 0) ? undefined : t("There were too few answers.")) : figures.people.some((one) => one.firsts) ? undefined : t("There were too few answers.")),
    brief: (figures) => {
      if (figures.people.length === 2) return say.shortLength(Math.min(...figures.people.filter((one) => one.reply >= 0).map((one) => one.reply)));
      return say.percent(Math.max(...figures.people.map((one) => one.firsts)), figures.conversations);
    },
    says: (figures, view) => {
      if (figures.people.length === 2) {
        const [quick] = figures.people.filter((one) => one.reply >= 0).sort((a, b) => a.reply - b.reply || a.id - b.id);
        const name = person(figures, view, quick.id);
        return quick.reply ? t("{name} usually answers after {time}", { name, time: say.length(quick.reply) }) : t("{name} usually answers within a minute", { name });
      }
      const [best] = [...figures.people].sort((a, b) => b.firsts - a.firsts || a.id - b.id);
      return t("{name} answers first in {share} of all conversations", { name: person(figures, view, best.id), share: say.percent(best.firsts, figures.conversations) });
    },
    rows: (figures, view) => people(figures, view, (one) => one.firsts, (one) => (one.reply < 0 ? say.number(one.firsts) : `${say.number(one.firsts)} (${say.shortLength(one.reply)})`)),
  },
  starter: {
    title: () => t("Who starts talking"),
    means: () => t("The first message after eight hours of silence starts a conversation. A larger bubble means more of them."),
    colour: "tomato",
    at: (figures) => figures.places.starter,
    missing: (figures) => alone(figures) ?? (figures.conversations ? undefined : t("No conversation began in this period.")),
    brief: (figures) => say.number(Math.max(...figures.people.map((one) => one.starts))),
    says: (figures, view) => {
      const [best] = [...figures.people].sort((a, b) => b.starts - a.starts || a.id - b.id);
      return plural(best.starts, "{name} opened {number} of {total} conversations", "{name} opened {number} of {total} conversations", { number: say.number(best.starts), name: person(figures, view, best.id), total: say.number(figures.conversations) });
    },
    rows: (figures, view) => people(figures, view, (one) => one.starts),
  },
  share: {
    title: () => t("Who wrote how much"),
    means: () => t("Everybody’s share of all messages. The smaller bands are drawn a little taller than their share, so that they can be read."),
    colour: "white",
    at: (figures) => figures.places.share,
    missing: alone,
    brief: (figures) => say.percent(figures.people[0].messages, figures.total),
    says: (figures, view) => t("{name} wrote {share} of all messages", { name: person(figures, view, figures.people[0].id), share: say.percent(figures.people[0].messages, figures.total) }),
    rows: (figures, view) => people(figures, view, (one) => one.messages, (one) => `${say.number(one.messages)} (${say.percent(one.messages, figures.total)})`),
  },
  week: {
    title: () => t("The usual hour"),
    means: () => t("All messages by weekday and hour. The widest bar is the hour of the week at which most is written."),
    colour: "sky",
    at: (figures) => figures.places.week,
    brief: (figures) => {
      const cells = figures.week.flat();
      const best = cells.indexOf(Math.max(...cells));
      return `${say.weekday(Math.floor(best / 24), "short")} ${say.hour(best % 24)}`;
    },
    says: (figures) => {
      const cells = figures.week.flat();
      const best = cells.indexOf(Math.max(...cells));
      return t("{weekday}, {time}", { weekday: say.weekday(Math.floor(best / 24)), time: say.hour(best % 24) });
    },
    rows: (figures) => {
      const sums = figures.week.map((row) => row.reduce((sum, count) => sum + count, 0));
      return [
        ...under(t("Messages by day of the week"), share(sums.map((sum, index) => ({ name: say.weekday(index), value: say.number(sum) })), sums)),
        ...under(t("Messages by hour"), share(figures.hours.map((sum, hour) => ({ name: say.hour(hour), value: say.number(sum) })), figures.hours)),
      ];
    },
  },
  night: {
    title: () => t("After midnight"),
    means: ({ nights: { each } }) => (each > 1 ? t("Messages between midnight and five in the morning, one star for every {number}, placed at the minute it was sent.", { number: each }) : t("Messages between midnight and five in the morning, one star for each, placed at the minute it was sent.")),
    colour: "navy",
    at: (figures) => figures.places.night,
    missing: (figures) => (figures.nights.total ? undefined : t("Nobody wrote between midnight and five.")),
    brief: (figures) => say.number(figures.nights.total),
    says: (figures) => plural(figures.nights.total, "{number} message between midnight and five", "{number} messages between midnight and five", { number: say.number(figures.nights.total) }),
    rows: (figures, view) => people(figures, view, (one) => one.nights),
  },
  emoji: {
    title: () => t("The favourite emoji"),
    means: () => t("How often each emoji was sent. Skin tones count as emoji of their own."),
    colour: "mint",
    at: (figures) => figures.places.emoji,
    missing: (figures) => (figures.emoji.total ? undefined : t("There are no emoji in this period.")),
    brief: (figures) => figures.emoji.top[0][0],
    says: (figures) => `${figures.emoji.top[0][0]} × ${say.number(figures.emoji.top[0][1])}`,
    rows: (figures, view) => [
      { name: t("Emoji count"), value: say.number(figures.emoji.total) },
      ...share(
        figures.emoji.top.map(([mark, count]) => ({ name: mark, value: say.number(count) })),
        figures.emoji.top.map(([, count]) => count),
      ),
      ...under(t("Who sent most"), people(figures, view, (one) => one.emoji).slice(0, 5)),
    ],
  },
  words: {
    title: (figures) => (figures.words.spans[0]?.unit === "quarter" ? t("The word of the quarter") : figures.words.spans[0]?.unit === "year" ? t("The word of the year") : t("The word of the month")),
    means: ({ words: { spans } }) =>
      spans.length < 2
        ? t("The word that stands in the most messages. Names, links and small words such as “and” do not count.")
        : spans[0].unit === "quarter"
          ? t("The word that sets each quarter apart: used often then, and much less in all the others. Names, links and small words such as “and” do not count.")
          : spans[0].unit === "year"
            ? t("The word that sets each year apart: used often then, and much less in all the others. Names, links and small words such as “and” do not count.")
            : t("The word that sets each month apart: used often then, and much less in all the others. Names, links and small words such as “and” do not count."),
    colour: "tomato",
    at: (figures) => {
      const best = figures.words.spans.reduce<{ first: number; last: number; messages: number } | undefined>((most, span) => (span.messages > (most?.messages ?? 0) ? span : most), undefined);
      return best ? Math.floor((best.first + best.last) / 2) : figures.first;
    },
    missing: (figures, view) => (!view.words ? t("Words are covered. Uncover them at the top to see this poster.") : figures.words.spans.length ? undefined : t("No word was used often enough.")),
    brief: (figures, view) => (view.words ? figures.words.spans.reduce((most, span) => (span.messages > most.messages ? span : most)).word : ""),
    says: (figures) => {
      const best = figures.words.spans.reduce((most, span) => (span.messages > most.messages ? span : most));
      return `${say.span(best)}: ${best.word}`;
    },
    rows: (figures, view) =>
      view.words
        ? [
            ...share(
              figures.words.spans.map((span) => ({ name: say.span(span), value: `${span.word} (${say.number(span.messages)})` })),
              figures.words.spans.map((span) => span.messages),
            ),
            ...under(
              t("Most used words"),
              share(
                figures.words.top.map(([word, count]) => ({ name: word, value: say.number(count) })),
                figures.words.top.map(([, count]) => count),
              ),
            ),
          ]
        : [],
  },
  media: {
    title: () => t("Sent without words"),
    means: (figures) => {
      const each = marksFor.media(figures);
      return each > 1
        ? t("Photos, videos, voice messages, stickers and links, one shape for every {number}. If the export only says that something was left out, it counts as an attachment.", { number: each })
        : t("Photos, videos, voice messages, stickers and links, one shape for each. If the export only says that something was left out, it counts as an attachment.");
    },
    colour: "butter",
    at: (figures) => figures.places.media,
    missing: (figures) => (figures.mediaTotal + figures.links.total ? undefined : t("Nothing but words was sent.")),
    brief: (figures) => say.number(figures.mediaTotal + figures.links.total),
    says: (figures) => {
      const [first, second] = [countOf("media", figures.mediaTotal), countOf("link", figures.links.total)];
      return !figures.links.total ? first : !figures.mediaTotal ? second : t("{first} and {second}", { first, second });
    },
    rows: (figures, view) => {
      const kinds = ([...mediaKinds, "link"] as const).map((kind) => ({ kind, count: kind === "link" ? figures.links.total : figures.media[kind as Exclude<Kind, "text"> & keyof Figures["media"]] })).filter((one) => one.count);
      return [
        ...share(
          kinds.map(({ kind, count }) => ({ name: countOf(kind, count), value: "" })),
          kinds.map(({ count }) => count),
        ),
        ...(view.words ? under(t("Linked sites"), figures.links.sites.map(([site, count]) => ({ name: view.names || !holdsName(site, figures.people.map((one) => one.name)) ? site : t("An address with a name in it"), value: say.number(count) }))) : []),
        ...under(t("Who sent most"), people(figures, view, (one) => one.media + one.links).slice(0, 5)),
      ];
    },
  },
  versus: {
    title: () => t("Two parts, side by side"),
    means: () => t("Two stretches of the chat, each measured by itself. Stop the tape at any day and cut it there, or put two years next to each other."),
    colour: "tomato",
    at: (figures) => figures.parts?.[1].first ?? figures.first,
    exact: true,
    missing: (figures) => (figures.parts?.every((part) => part.total) ? undefined : t("One of the two parts has no messages.")),
    brief: (figures) => {
      const [one, two] = figures.parts ?? [];
      return say.change(one && two && one.perDay ? two.perDay / one.perDay - 1 : 0);
    },
    says: (figures) => t("{first} and then {second} messages", { first: say.number(figures.parts?.[0].total ?? 0), second: say.number(figures.parts?.[1].total ?? 0) }),
    rows: (figures, view) => (figures.parts ?? []).map((part, index) => ({ name: view.dates ? say.stretch(part, true) : index ? t("The second part") : t("The first part"), value: t("{number} a day", { number: say.number(part.perDay, 1) }) })),
  },
};

export type Stop = { track: TrackId; place: number };

/** The middle of what was said on a day, in days from the beginning. On a long tape a day is one step. */
function middleOf({ first, bars: { size, counts } }: Pick<Figures, "first" | "bars">, day: number): number {
  const noon = day - first + 0.5;
  if (size >= 1) return noon;
  const steps = Math.round(1 / size);
  const from = (day - first) * steps;
  const half = counts.slice(from, from + steps).reduce((sum, count) => sum + count, 0) / 2;
  if (!half) return noon;
  let at = from;
  for (let said = counts[at]; said < half; said += counts[at]) at += 1;
  return (at + 0.5) * size;
}

/**
 * Where on the tape each poster is let in, in days from its beginning. What happened on a certain
 * day stays there; the rest moves aside until no two of them share a spot. The whole tape stands
 * at its end, behind the last message, and nothing comes after it.
 */
export function stopsOf(figures: Figures, view: View, wanted: readonly TrackId[] = trackIds, apart = 4): Stop[] {
  const there = wanted.filter((id) => !tracks[id].missing?.(figures, view)).sort((a, b) => Number(tracks[b].exact ?? false) - Number(tracks[a].exact ?? false));
  const { size: grain, counts } = figures.bars;
  const edge = grain / 2;
  const [begin, end] = grain < 1 ? [counts.findIndex(Boolean), counts.findLastIndex(Boolean)].map((step) => (step + 0.5) * grain) : [edge, figures.perDay.length - edge];
  // On a tape of a few days the busiest hour stands at its hour.
  const ideal = (track: TrackId) => (track === "total" ? end : grain < 1 && track === "hour" ? figures.hour.at / DAY + 1 / 48 - figures.first : middleOf(figures, tracks[track].at(figures)));
  // Where many meet on a short stretch, they move closer together.
  for (let room = Math.max(grain, Math.min(apart, (end - begin) / Math.max(1, there.length - 1))); ; room *= 0.8) {
    const placed: Stop[] = [];
    for (const track of there) {
      const best = Math.min(end, Math.max(edge, ideal(track)));
      const free = (place: number) => place >= edge && place <= end && placed.every((stop) => Math.abs(stop.place - place) >= room - 0.001);
      let place = free(best) ? best : undefined;
      for (let away = edge; place === undefined && away <= end; away += edge) place = [best - away, best + away].find(free);
      if (place === undefined) break;
      placed.push({ track, place });
    }
    if (placed.length === there.length || room < grain / 100) return placed.sort((a, b) => a.place - b.place);
  }
}
