// Posters as files. The list of shapes that the page shows as SVG is painted on a canvas.
import { makeZip } from "@/engine/zip";
import { type Face, setRuler } from "./measure";
import type { Scene } from "./sheet";

type Letters = Record<Face, { family: string; weight: number }>;

/** Asks the page which fonts it uses, because that depends on the language. */
function lettersOf(): Letters {
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  probe.setAttribute("class", "poster hidden-text");
  document.body.append(probe);
  const read = (face: Face) => {
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("class", `p-${face}`);
    probe.append(text);
    const style = getComputedStyle(text);
    return { family: style.fontFamily, weight: Number(style.fontWeight) || 400 };
  };
  const letters = { figure: read("figure"), display: read("display"), text: read("text"), emoji: read("emoji") };
  probe.remove();
  return letters;
}

const fontOf = (letters: Letters, face: Face, size: number, weight: number, family = letters[face].family) => `${face === "text" ? weight : face === "figure" ? 400 : letters[face].weight} ${size}px ${family}`;

/**
 * Waits for the pieces of the fonts that a text needs. Every font of the list is asked for by
 * itself: a stand-in that is not on this device would otherwise end the waiting for all of them.
 */
const loadLetters = (letters: Letters, face: Face, weight: number, text: string): Promise<unknown> =>
  Promise.allSettled(letters[face].family.split(",").map((family) => document.fonts.load(fontOf(letters, face, 64, weight, family.trim()), text)));

let version = 0;
const listeners = new Set<() => void>();
/** Counts up when a font has arrived that a layout was waiting for. */
export const lettersVersion = {
  watch: (fn: () => void): (() => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  now: () => version,
};

/** Lets the layout ask a canvas how wide its words are, in the fonts that this page really shows. */
export function askRealLetters(): void {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  const letters = lettersOf();
  const known = new Map<string, number>();
  const again = () => {
    known.clear();
    version += 1;
    for (const listener of listeners) listener();
  };
  const asked = new Set<string>();
  const waiting = new Map<string, { face: Face; weight: number; text: string }>();
  const fontsHere = () => [...document.fonts].filter((font) => font.status === "loaded").length;
  let before = 0;
  const load = async () => {
    const list = [...waiting.values()];
    waiting.clear();
    const here = before;
    await Promise.all(list.map(({ face, weight, text }) => loadLetters(letters, face, weight, text)));
    // Only when a font came in since the first question were the answers wrong.
    if (fontsHere() !== here) again();
  };
  setRuler((text, face, weight) => {
    const key = `${face} ${weight} ${text}`;
    if (!asked.has(key)) {
      asked.add(key);
      if (!waiting.size) {
        before = fontsHere();
        setTimeout(load, 0);
      }
      waiting.set(key, { face, weight, text });
    }
    let width = known.get(key);
    if (width === undefined) {
      context.font = fontOf(letters, face, 100, weight);
      context.fontKerning = face === "figure" ? "none" : "auto";
      width = context.measureText(text).width / 100;
      known.set(key, width);
    }
    return width;
  });
  // Everything that was laid out before this is measured once more.
  again();
}

/**
 * Chrome packs a picture only while the page has nothing else to do, and puts it off for seconds when there
 * is always something. Whoever saves a poster is waiting for it: after a moment it is packed at once.
 */
const pack = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => {
    const late = setTimeout(() => {
      const [kind, content] = canvas.toDataURL("image/png").split(",");
      if (!kind.startsWith("data:image/png")) return;
      const signs = atob(content);
      const bytes = new Uint8Array(signs.length);
      for (let at = 0; at < bytes.length; at += 1) bytes[at] = signs.charCodeAt(at);
      resolve(new Blob([bytes], { type: "image/png" }));
    }, 400);
    canvas.toBlob((blob) => {
      clearTimeout(late);
      resolve(blob);
    }, "image/png");
  });

export async function paintPoster(scene: Scene): Promise<Blob> {
  const letters = lettersOf();
  const needed = new Map<string, { face: Face; weight: number; text: string }>();
  for (const shape of scene.shapes) {
    if (shape.s !== "text") continue;
    const key = `${shape.face} ${shape.weight}`;
    needed.set(key, { face: shape.face, weight: shape.weight, text: (needed.get(key)?.text ?? "") + shape.text });
  }
  // A canvas does not wait for a font: every piece that this poster needs has to be there first.
  await Promise.all([...needed.values()].map(({ face, weight, text }) => loadLetters(letters, face, weight, text)));
  const canvas = document.createElement("canvas");
  canvas.width = scene.width;
  canvas.height = scene.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = scene.ground;
  context.fillRect(0, 0, scene.width, scene.height);
  context.textBaseline = "alphabetic";
  context.direction = scene.rtl ? "rtl" : "ltr";
  for (const shape of scene.shapes) {
    if (shape.s === "rect") {
      context.fillStyle = shape.fill;
      context.fillRect(shape.x, shape.y, shape.w, shape.h);
    } else if (shape.s === "disc") {
      context.fillStyle = shape.fill;
      context.beginPath();
      context.arc(shape.x, shape.y, shape.r, 0, 2 * Math.PI);
      context.fill();
    } else if (shape.s === "path") {
      const path = new Path2D(shape.d);
      if (shape.fill) {
        context.fillStyle = shape.fill;
        context.fill(path);
      }
      if (shape.stroke) {
        context.strokeStyle = shape.stroke;
        context.lineWidth = shape.line ?? 1;
        context.stroke(path);
      }
    } else {
      context.save();
      context.translate(shape.x, shape.y);
      if (shape.turn) context.rotate((shape.turn * Math.PI) / 180);
      context.fillStyle = shape.fill;
      context.font = fontOf(letters, shape.face, shape.size, shape.weight);
      context.fontKerning = shape.face === "figure" ? "none" : "auto";
      context.textAlign = shape.anchor === "middle" ? "center" : shape.anchor;
      // The layout has reserved this much. A word that turned out wider is drawn narrower, never cut.
      context.fillText(shape.text, 0, 0, shape.room === undefined ? undefined : shape.room * 1.01 + 1);
      context.restore();
    }
  }
  const blob = await pack(canvas);
  // Gives the memory back at once: a dozen of these are made in a row.
  canvas.width = 0;
  if (!blob) throw new Error("no picture");
  return blob;
}

/** All posters in one ZIP, numbered in their order. Reports after each picture. */
export async function paintAll(list: readonly { scene: Scene; name: string }[], done: (count: number) => void): Promise<Blob> {
  const files: { name: string; blob: Blob }[] = [];
  for (const [index, { scene, name }] of list.entries()) {
    files.push({ name: `${String(index + 1).padStart(2, "0")} ${name}`, blob: await paintPoster(scene) });
    done(index + 1);
  }
  return makeZip(files);
}
