import { analyze } from "./import";
import type { Order } from "./recap";

self.onmessage = async ({ data }: MessageEvent<{ file: File; order: Order }>) => {
  self.postMessage(await analyze(data.file, data.order));
};
