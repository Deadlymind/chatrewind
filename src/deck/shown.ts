import { paint, type SchemeName } from "@/posters/palette";
import { draw, type Figures, type Look, type TrackId } from "@/posters/scenes";
import { type Stop, tracks } from "@/posters/tracks";
import type { Shown } from "./Stage";
import type { Splice } from "./TapeWindow";

export const colourOf = (track: TrackId, colours: Partial<Record<TrackId, SchemeName>> = {}): SchemeName => colours[track] ?? tracks[track].colour;

/** Draws the posters that belong to some places on the tape. */
export const showPosters = (figures: Figures, look: Look, stops: readonly Stop[], colours?: Partial<Record<TrackId, SchemeName>>): Shown[] =>
  stops.map(({ track, place }) => ({ track, place, title: tracks[track].title(figures), says: tracks[track].says(figures, look), scene: draw(track, figures, look, colourOf(track, colours)) }));

/** The coloured pieces that are let into the tape. */
export const splicesOf = (posters: readonly Pick<Shown, "track" | "place" | "title">[], colours?: Partial<Record<TrackId, SchemeName>>): Splice[] => posters.map(({ track, place, title }) => ({ place, title, colour: paint[colourOf(track, colours)], end: track === "total" }));
