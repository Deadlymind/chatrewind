// The sample, read and measured on the machine that builds the page: the first picture is in
// the markup before any script has run.
import { contentsOf } from "@/engine/desk";
import { compare, daysOf, find, halvesOf } from "@/engine/findings";
import { assemble, readText } from "@/engine/open";
import type { Reading } from "@/engine/types";
import { clubName, sampleText } from "./sample";
import type { Sample } from "./sample-days";

let made: Sample | undefined;
export function englishSample(): Sample {
  if (!made) {
    const chat = assemble([readText(`${clubName()}.txt`, sampleText(), { order: "dmy" }) as Reading]);
    const days = daysOf(chat);
    made = { contents: contentsOf(chat), figures: { ...find(chat, days), parts: compare(chat, halvesOf(days)) } };
  }
  return made;
}
