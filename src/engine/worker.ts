import { makeDesk } from "./desk";
import type { Answer, Ask, Name } from "./protocol";
import { ReadError } from "./types";

const desk = makeDesk();
const reply = (answer: Answer) => self.postMessage(answer);

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  const { id, name, ask } = data;
  try {
    const work = desk[name as Name] as (ask: unknown, progress: (done: number) => void) => unknown;
    reply({ id, done: await work(ask, (progress) => reply({ id, progress })) });
  } catch (error) {
    reply({ id, failed: error instanceof ReadError ? { text: error.text, columns: error.columns } : { text: "" } });
  }
};
