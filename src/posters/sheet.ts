// A poster is a list of shapes. The page turns the list into SVG and the export into a canvas,
// so the saved picture is the one on the screen.
import { type Face, fit, fitLines, widthOf } from "./measure";
import { paint } from "./palette";

export type Anchor = "start" | "middle" | "end";
export type Shape =
  | { s: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { s: "disc"; x: number; y: number; r: number; fill: string }
  | { s: "path"; d: string; fill?: string; stroke?: string; line?: number }
  | { s: "text"; x: number; y: number; text: string; size: number; face: Face; weight: number; fill: string; anchor: Anchor; turn?: number; own?: boolean; room?: number };

export type Scene = { width: number; height: number; rtl: boolean; ground: string; shapes: Shape[] };
export type TextStyle = { size: number; face?: Face; weight?: number; fill: string; anchor?: Anchor; turn?: number; own?: boolean };

const short = (value: number): number => Math.round(value * 10) / 10;

export class Sheet {
  readonly width = 1080;
  readonly height: number;
  readonly rtl: boolean;
  readonly shapes: Shape[] = [];
  ground: string;

  constructor(height: number, ground: string, rtl: boolean) {
    this.height = height;
    this.ground = ground;
    this.rtl = rtl;
  }

  /** Words begin at the right in Arabic and Urdu: a distance from the side where reading starts. */
  across(x: number): number {
    return this.rtl ? this.width - x : x;
  }

  rect(x: number, y: number, w: number, h: number, fill: string): void {
    this.shapes.push({ s: "rect", x: short(x), y: short(y), w: short(w), h: short(h), fill });
  }

  disc(x: number, y: number, r: number, fill: string): void {
    this.shapes.push({ s: "disc", x: short(x), y: short(y), r: short(r), fill });
  }

  /** The upper half of a disc. */
  dome(x: number, y: number, r: number, fill: string): void {
    this.path(`M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 0 1 ${short(2 * r)} 0z`, fill);
  }

  /** Many discs of one colour in a single shape. */
  discs(list: readonly (readonly [x: number, y: number, r: number])[], fill: string): void {
    const d = list
      .filter(([, , r]) => r > 0.2)
      .map(([x, y, r]) => `M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 1 0 ${short(2 * r)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-2 * r)} 0z`)
      .join("");
    if (d) this.path(d, fill);
  }

  /** Many upright boxes of one colour in a single shape. */
  boxes(list: readonly (readonly [x: number, y: number, w: number, h: number])[], fill: string): void {
    const d = list
      .filter(([, , w, h]) => w > 0 && h > 0)
      .map(([x, y, w, h]) => `M${short(x)} ${short(y)}h${short(w)}v${short(h)}h${short(-w)}z`)
      .join("");
    if (d) this.path(d, fill);
  }

  path(d: string, fill: string): void {
    this.shapes.push({ s: "path", d, fill });
  }

  stroke(d: string, stroke: string, line: number): void {
    this.shapes.push({ s: "path", d, stroke, line });
  }

  ring(x: number, y: number, r: number, line: number, stroke: string): void {
    this.stroke(`M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 1 0 ${short(2 * r)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-2 * r)} 0z`, stroke, line);
  }

  /** `x` counts from the side where reading starts, `y` is the line the letters stand on. */
  text(text: string, x: number, y: number, { size, face = "text", weight = face === "text" ? 600 : 400, fill, anchor = "start", turn, own }: TextStyle): number {
    const room = widthOf(text, face, weight) * size;
    if (text) this.shapes.push({ s: "text", x: short(this.across(x)), y: short(y), text, size: short(size), face, weight, fill, anchor, room: short(room), ...(turn ? { turn } : {}), ...(own ? { own } : {}) });
    return room;
  }

  /** Digits, emoji and Latin letters that stay on their side of the paper in every language. */
  fixed(text: string, x: number, y: number, { size, face = "text", weight = face === "text" ? 600 : 400, fill, anchor = "start" }: Omit<TextStyle, "turn" | "own">): void {
    // Where writing runs to the left, a text that starts at x ends to the left of it.
    const side: Anchor = !this.rtl || anchor === "middle" ? anchor : anchor === "start" ? "end" : "start";
    this.shapes.push({ s: "text", x: short(x), y: short(y), text, size: short(size), face, weight, fill, anchor: side });
  }

  /** Sentences in as many lines as they need, up to `count`. Returns the line below them. */
  lines(text: string, x: number, y: number, width: number, count: number, style: TextStyle, leading = 1.28): number {
    const { size, lines } = fitLines(text, width, style.size, count, style.face ?? "text", style.weight ?? (style.face && style.face !== "text" ? 400 : 600));
    lines.forEach((line, index) => {
      this.text(line, x, y + index * size * leading, { ...style, size });
    });
    return y + lines.length * size * leading;
  }

  /** The figure, as large as it goes. Returns its size. `top` is where the digits begin. */
  figure(text: string, x: number, top: number, width: number, most: number, fill: string, anchor: Anchor = "start"): number {
    const size = fit(text, width, most, "figure");
    this.text(text, x, top + size * 0.735, { size, face: "figure", fill, anchor });
    return size;
  }

  /** A strip of torn tape with something written on it. `x` is its near end, `y` its middle. Returns its length. */
  tape(text: string, x: number, y: number, size: number, most: number, anchor: Anchor = "start", colour: string = this.ground === paint.butter ? paint.white : paint.butter, turn = -1.6): number {
    const letters = fit(text, most - size * 1.3, size, "text", 700);
    const length = widthOf(text, "text", 700) * letters + size * 1.3;
    const middle = this.across(anchor === "start" ? x + length / 2 : anchor === "end" ? x - length / 2 : x);
    this.path(torn(middle, y, length, size * 1.62, turn), colour);
    const angle = (turn * Math.PI) / 180;
    this.shapes.push({ s: "text", x: short(middle - Math.sin(angle) * letters * 0.34), y: short(y + Math.cos(angle) * letters * 0.34), text, size: short(letters), face: "text", weight: 700, fill: paint.navy, anchor: "middle", room: short(length - size), turn, own: true });
    return length;
  }

  done(): Scene {
    return { width: this.width, height: this.height, rtl: this.rtl, ground: this.ground, shapes: this.shapes };
  }
}

/** The outline of a strip of tape, torn off at both ends. */
export function torn(x: number, y: number, length: number, height: number, turn = 0): string {
  const teeth = 6;
  const depth = height / 9;
  const points: [number, number][] = [];
  for (let step = 0; step <= teeth; step += 1) points.push([length / 2 - (step % 2 ? depth : 0), -height / 2 + (height * step) / teeth]);
  for (let step = teeth; step >= 0; step -= 1) points.push([-length / 2 + (step % 2 ? depth : 0), -height / 2 + (height * step) / teeth]);
  const angle = (turn * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return `M${points.map(([px, py]) => `${short(x + px * cos - py * sin)} ${short(y + px * sin + py * cos)}`).join("L")}z`;
}
