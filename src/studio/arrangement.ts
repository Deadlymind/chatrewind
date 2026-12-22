// Which posters are on the tape, in which order and in which colours. Nothing in here comes from
// a chat, so it can be remembered from one visit to the next.
import { type SchemeName, schemeNames } from "@/posters/palette";
import { type Format, formats, type TrackId, trackIds } from "@/posters/scenes";
import type { Stop } from "@/posters/tracks";

export type Colours = Partial<Record<TrackId, SchemeName>>;
export type Arrangement = {
  /** Whether "ChatRewind" stands on the posters. */
  signed: boolean;
  /** The running order, once somebody changed it. Until then the posters follow the tape. */
  order?: readonly TrackId[];
  off: readonly TrackId[];
  colours: Colours;
  format: Format;
};
/** Twelve posters: the comparison has to be asked for, and the words are covered. */
export const plain: Arrangement = { off: ["versus"], colours: {}, format: "portrait", signed: true };

const isTrack = (value: unknown): value is TrackId => trackIds.includes(value as TrackId);

/** First the whole tape, then everything in the order in which it comes by. */
export function naturalOrder(stops: readonly Stop[]): TrackId[] {
  const byTape = stops.map(({ track }) => track);
  return [...byTape.filter((id) => id === "total"), ...byTape.filter((id) => id !== "total"), ...trackIds.filter((id) => !byTape.includes(id))];
}

/** The order somebody gave, completed with whatever it does not mention. */
export function runningOrder(order: Arrangement["order"], stops: readonly Stop[]): TrackId[] {
  const natural = naturalOrder(stops);
  return order ? [...order, ...natural.filter((id) => !order.includes(id))] : natural;
}

export function move(order: readonly TrackId[], id: TrackId, to: number): TrackId[] {
  const rest = order.filter((one) => one !== id);
  const place = Math.min(rest.length, Math.max(0, to));
  return [...rest.slice(0, place), id, ...rest.slice(place)];
}

/** Gives every poster a colour by chance, but never the same one to two neighbours. */
export function mixColours(order: readonly TrackId[], random: () => number = Math.random): Colours {
  const colours: Colours = {};
  let before: SchemeName | undefined;
  let bag: SchemeName[] = [];
  for (const id of order) {
    // Each colour comes up once before any of them comes up again.
    if (!bag.some((colour) => colour !== before)) bag = [...bag, ...schemeNames];
    const free = bag.filter((colour) => colour !== before);
    const colour = free[Math.min(free.length - 1, Math.floor(random() * free.length))];
    bag.splice(bag.indexOf(colour), 1);
    colours[id] = colour;
    before = colour;
  }
  return colours;
}

/** Takes what an earlier version of this page may have stored, and leaves out what it does not know. */
export function readArrangement(stored: unknown): Arrangement {
  if (typeof stored !== "object" || stored === null) return plain;
  const { order, off, colours, format, signed } = stored as Record<string, unknown>;
  const tracks = Array.isArray(order) ? [...new Set(order.filter(isTrack))] : [];
  return {
    ...(tracks.length ? { order: tracks } : {}),
    off: Array.isArray(off) ? off.filter(isTrack) : plain.off,
    colours: typeof colours === "object" && colours !== null ? Object.fromEntries(Object.entries(colours).filter(([id, colour]) => isTrack(id) && schemeNames.includes(colour as SchemeName))) : {},
    format: typeof format === "string" && format in formats ? (format as Format) : plain.format,
    signed: signed !== false,
  };
}
