// ZIP files, as much of them as this app needs. Reading asks the file for its list of contents
// and then only for the one part it wants, so an export with two gigabytes of photos opens as
// quickly as one without. Writing stores pictures as they are: a PNG does not get any smaller.

export type Part = { name: string; size: number; packed: number; method: number; at: number };
const u16 = (view: DataView, at: number) => view.getUint16(at, true);
const u32 = (view: DataView, at: number) => view.getUint32(at, true);
const viewOf = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

/** The contents, or undefined when this is not a ZIP file. */
export async function listZip(file: Blob): Promise<Part[] | undefined> {
  // The list stands at the end, after it a comment of up to 64 KB.
  const from = Math.max(0, file.size - 65_557);
  const tail = await viewOf(file, from, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && u32(tail, end) !== 0x06054b50) end -= 1;
  if (end < 0) return undefined;
  let count = u16(tail, end + 10);
  let size = u32(tail, end + 12);
  let start = u32(tail, end + 16);
  // Beyond 4 GB or 65,535 files the true numbers stand in a second record.
  if ((start === 0xffffffff || count === 0xffff || size === 0xffffffff) && end >= 20 && u32(tail, end - 20) === 0x07064b50) {
    const at = Number(tail.getBigUint64(end - 20 + 8, true));
    const more = await viewOf(file, at, at + 56);
    if (more.byteLength === 56 && u32(more, 0) === 0x06064b50) {
      count = Number(more.getBigUint64(32, true));
      size = Number(more.getBigUint64(40, true));
      start = Number(more.getBigUint64(48, true));
    }
  }
  const list = await viewOf(file, start, start + size);
  const parts: Part[] = [];
  for (let at = 0, left = count; left > 0 && at + 46 <= list.byteLength && u32(list, at) === 0x02014b50; left -= 1) {
    const nameLength = u16(list, at + 28);
    const extraLength = u16(list, at + 30);
    const bytes = new Uint8Array(list.buffer, at + 46, nameLength);
    let packed = u32(list, at + 20);
    let whole = u32(list, at + 24);
    let offset = u32(list, at + 42);
    for (let extra = at + 46 + nameLength, stop = extra + extraLength; extra + 4 <= stop; extra += 4 + u16(list, extra + 2)) {
      if (u16(list, extra) !== 1) continue;
      let field = extra + 4;
      const next = () => {
        field += 8;
        return Number(list.getBigUint64(field - 8, true));
      };
      if (whole === 0xffffffff) whole = next();
      if (packed === 0xffffffff) packed = next();
      if (offset === 0xffffffff) offset = next();
    }
    parts.push({ name: new TextDecoder().decode(bytes), size: whole, packed, method: u16(list, at + 10), at: offset });
    at += 46 + nameLength + extraLength + u16(list, at + 32);
  }
  return parts;
}

/** The bytes of one part. */
export async function openPart(file: Blob, part: Part): Promise<ArrayBuffer> {
  const head = await viewOf(file, part.at, part.at + 30);
  if (head.byteLength < 30 || u32(head, 0) !== 0x04034b50) throw new Error("broken archive");
  const from = part.at + 30 + u16(head, 26) + u16(head, 28);
  const packed = file.slice(from, from + part.packed);
  if (part.method === 0) return packed.arrayBuffer();
  if (part.method !== 8) throw new Error("unknown packing");
  return new Response(packed.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
}

const table = Uint32Array.from({ length: 256 }, (_, start) => {
  let value = start;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});
export function crc32(bytes: Uint8Array): number {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = table[(sum ^ byte) & 255] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}

/** Puts files into one archive without packing them again. */
export async function makeZip(files: readonly { name: string; blob: Blob }[], when = new Date()): Promise<Blob> {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const body: BlobPart[] = [];
  const list: BlobPart[] = [];
  let at = 0;
  let listed = 0;
  for (const { name, blob } of files) {
    const title = new TextEncoder().encode(name);
    const sum = crc32(new Uint8Array(await blob.arrayBuffer()));
    const common = (view: DataView, from: number) => {
      view.setUint16(from, 20, true);
      view.setUint16(from + 2, 0x0800, true); // names are UTF-8
      view.setUint16(from + 4, 0, true);
      view.setUint16(from + 6, time, true);
      view.setUint16(from + 8, date, true);
      view.setUint32(from + 10, sum, true);
      view.setUint32(from + 14, blob.size, true);
      view.setUint32(from + 18, blob.size, true);
      view.setUint16(from + 22, title.length, true);
    };
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    common(head, 4);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    common(entry, 6);
    entry.setUint32(42, at, true);
    body.push(head.buffer, title, blob);
    list.push(entry.buffer, title);
    at += 30 + title.length + blob.size;
    listed += 46 + title.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, listed, true);
  end.setUint32(16, at, true);
  return new Blob([...body, ...list, end.buffer], { type: "application/zip" });
}
