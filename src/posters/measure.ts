// How wide words are. In a browser a canvas is asked, which knows the fonts this device really
// shows. Posters are laid out in the build as well, where there is none: there a table of measured
// letters has to do, and letters outside of it are estimated.
import { widths } from "./widths";

export type Face = "figure" | "display" | "text" | "emoji";
type Ruler = (text: string, face: Face, weight: number) => number;
let ruler: Ruler | undefined;
/** Hands over a canvas that knows the real fonts. From then on it decides, and not the tables. */
export const setRuler = (next: Ruler | undefined): void => {
  ruler = next;
};

const wide = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/;
const joined = /[\u0590-\u08ff\u0900-\u0dff\ufb50-\ufdff\ufe70-\ufeff]/;

/** The width of a text at a font size of 1. */
export function widthOf(text: string, face: Face, weight = 500): number {
  if (face === "emoji") return 1.28;
  if (ruler) return ruler(text, face, weight);
  const table = face === "text" ? (weight >= 650 ? widths.textBold : widths.text) : widths.display;
  let sum = 0;
  for (const letter of text) {
    const known = table[letter];
    if (known !== undefined) sum += known;
    else sum += wide.test(letter) ? 1000 : joined.test(letter) ? 560 : face === "text" ? 560 : 700;
  }
  return sum / 1000;
}

/** The largest size, up to `most`, at which the text is not wider than `width`. */
export const fit = (text: string, width: number, most: number, face: Face, weight?: number): number => Math.min(most, width / Math.max(0.01, widthOf(text, face, weight)));

/** What a reader takes for one letter: a flag or a joined emoji is not cut in two. */
const lettersOf = (text: string): string[] => (typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(({ segment }) => segment) : [...text]);

/**
 * Cuts a name that would otherwise be printed smaller than `least`, and could not be read any
 * more. A telephone number loses its beginning: there all of them are alike.
 */
export function shorten(text: string, width: number, least: number, face: Face, weight?: number): string {
  const fits = (one: string) => widthOf(one, face, weight) * least <= width;
  if (fits(text)) return text;
  const letters = lettersOf(text);
  const isNumber = !/\p{L}/u.test(text);
  for (let count = letters.length - 1; count > 1; count -= 1) {
    const cut = isNumber ? `…${letters.slice(-count).join("").trimStart()}` : `${letters.slice(0, count).join("").trimEnd()}…`;
    if (fits(cut)) return cut;
  }
  return `${letters[0]}…`;
}

/** Breaks a text into lines. Languages without spaces break between any two letters. */
function wrap(text: string, width: number, size: number, face: Face, weight?: number): string[] {
  const words = text.split(/\s+/).flatMap((word) => (wide.test(word) && !/[\uac00-\ud7a3]/.test(word) ? [...word].map((letter, index) => (index ? letter : ` ${letter}`)) : [` ${word}`]));
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const longer = line ? line + word : word.trimStart();
    if (line && widthOf(longer, face, weight) * size > width) {
      lines.push(line);
      line = word.trimStart();
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest size at which the text fits into so many lines, and those lines. */
export function fitLines(text: string, width: number, most: number, count: number, face: Face, weight?: number): { size: number; lines: string[] } {
  for (let size = most; ; size *= 0.94) {
    const lines = wrap(text, width, size, face, weight);
    if (size < most * 0.4 || (lines.length <= count && lines.every((line) => widthOf(line, face, weight) * size <= width + 1))) return { size, lines };
  }
}
