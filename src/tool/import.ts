import { type Order, summarize } from "./recap";

const limit = 20 * 1024 * 1024;

export async function readFile(file: File) {
  if (!/\.(txt|zip)$/i.test(file.name)) throw Error("Choose a WhatsApp text export.");
  if (file.size > limit)
    throw Error("Use a chat export no larger than 20 MB. Choose “Without media” during export.");
  if (!file.size) throw Error("This file is empty.");
  let data: Uint8Array = new Uint8Array(await file.arrayBuffer());
  if (/\.zip$/i.test(file.name)) {
    const { unzipSync } = await import("fflate");
    let bytes = 0;
    let entries = 0;
    let zip: ReturnType<typeof unzipSync>;
    try {
      zip = unzipSync(data, {
        filter(f) {
          if (++entries > 10000) throw Error();
          if (!/\.txt$/i.test(f.name) || f.name.includes("__MACOSX")) return false;
          bytes += Math.max(f.originalSize, f.size);
          if (bytes > limit) throw Error();
          return true;
        },
      });
    } catch {
      throw Error(bytes > limit ? "The text in this archive exceeds 20 MB." :
        "No chat text found in that ZIP. Export the chat without media.");
    }
    const keys = Object.keys(zip).filter(k => zip[k].length);
    const key = keys.find(k => /(?:^|\/)_chat\.txt$/i.test(k)) ||
      keys.sort((a,b) => zip[b].length - zip[a].length)[0];
    if (!key) throw Error("No chat text found in that ZIP. Export the chat without media.");
    data = zip[key];
  }
  const encoding = data[0] === 255 && data[1] === 254 ? "utf-16le" :
    data[0] === 254 && data[1] === 255 ? "utf-16be" : "utf-8";
  const raw = new TextDecoder(encoding).decode(data);
  if (!raw.trim()) throw Error("This file is empty.");
  return raw;
}

export type Analysis = ReturnType<typeof summarize>;
export type Result = { data: Analysis; error?: never } | { error: string; data?: never };

export async function analyze(file: File, order: Order): Promise<Result> {
  try {
    return { data: summarize(await readFile(file), order) };
  } catch (e) {
    return { error: e instanceof Error && e.constructor === Error
      ? e.message : "Could not read messages." };
  }
}
