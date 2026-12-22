import { plural } from "@/i18n";
import * as say from "@/posters/say";
import type { Figures } from "@/posters/scenes";
import type { Shown } from "./Stage";

/** A place on the tape in words, for people who hear the page. */
export function describe(figures: Pick<Figures, "first" | "perDay" | "bars">, posters: readonly Shown[], position: number): string {
  const at = Math.floor(position);
  const date = say.date(figures.first + at, true);
  const poster = posters.find(({ place }) => Math.abs(place - position) < 0.3 * figures.bars.size);
  const count = figures.perDay[at] ?? 0;
  return `${date}. ${poster ? `${poster.title}: ${poster.says}` : plural(count, "{number} message", "{number} messages", { number: say.number(count) })}`;
}
