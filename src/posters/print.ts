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
  letters.figure.weight = 400;
  probe.remove();
  return letters;
}

const fontOf = (letters: Letters, face: Face, size: number, weight: number) => `${face === "text" ? weight : letters[face].weight} ${size}px ${letters[face].family}`;

/** Lets the layout ask a canvas about letters that are not in its tables. */
export function askRealLetters(): void {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  const letters = lettersOf();
  setRuler((text, face, weight) => {
    context.font = fontOf(letters, face, 100, weight);
    return context.measureText(text).width / 100;
  });
}

export async function paintPoster(scene: Scene): Promise<Blob> {
  const letters = lettersOf();
  const texts = scene.shapes.filter((shape) => shape.s === "text");
  // A canvas does not wait for a font: every slice that this poster needs has to be there first.
  await Promise.all([...new Set(texts.map((shape) => fontOf(letters, shape.face, 64, shape.weight)))].map((font) => document.fonts.load(font, texts.map((shape) => shape.text).join("")).catch(() => [])));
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
      context.textAlign = shape.anchor === "middle" ? "center" : shape.anchor;
      context.fillText(shape.text, 0, 0);
      context.restore();
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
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
