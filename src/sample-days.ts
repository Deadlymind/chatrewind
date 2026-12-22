import type { Contents } from "@/engine/protocol";
import type { Figures } from "@/posters/scenes";

/** A chat that has been read: what is in it, and what was found out about it. */
export type Sample = { contents: Contents; figures: Figures };
