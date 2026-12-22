import type { Contents } from "@/engine/protocol";
import type { Figures } from "@/posters/scenes";

/** A chat that has been read: what is in it, and what was found out about it. */
export type Sample = { contents: Contents; figures: Figures };
/** The first day of the second half. */
export const middleOf = (days: { first: number; last: number }): number => days.first + Math.ceil((days.last - days.first + 1) / 2);
