// Holds one chat and answers questions about it. Runs in the worker, or on the page where a
// browser has none.
import { yearOf } from "./clock";
import { daysOf, divide, find } from "./findings";
import { openFiles } from "./open";
import type { Asks, Contents, Name } from "./protocol";
import { around, search } from "./search";
import type { Chat } from "./types";

export type Desk = { [K in Name]: (ask: Asks[K]["ask"], progress: (done: number) => void) => Asks[K]["answer"] | Promise<Asks[K]["answer"]> };

export function contentsOf(chat: Chat): Contents {
  const years = new Map<number, number>();
  for (const { at } of chat.messages) years.set(yearOf(at), (years.get(yearOf(at)) ?? 0) + 1);
  const { title, source, people, notices, skipped, order, sure, columns } = chat;
  return { title, source, people, notices, skipped, order, sure, columns, ...daysOf(chat), total: chat.messages.length, years: [...years] };
}

export function makeDesk(): Desk {
  let chat: Chat | undefined;
  const here = (): Chat => {
    if (!chat) throw new Error("no chat");
    return chat;
  };
  return {
    async open({ files, ...options }) {
      const opened = await openFiles(files, options);
      if ("choices" in opened) return opened;
      chat = opened.chat;
      return contentsOf(chat);
    },
    measure({ days, parts }, progress) {
      const figures = find(here(), days, progress);
      return parts ? { ...figures, parts: divide(here(), parts.days, parts.cut) } : figures;
    },
    divide: ({ days, cut }) => divide(here(), days, cut),
    search: ({ query, days, who }) => search(here(), query, days, who),
    around: ({ index }) => around(here(), index),
  };
}
