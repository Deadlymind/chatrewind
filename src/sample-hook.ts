"use client";
// The sample in the visitor's language. The English one was measured while the page was built.
// For any other language the club's year is written again in that language and measured by the
// worker, words of the month and all.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Reader } from "@/engine/client";
import type { Contents } from "@/engine/protocol";
import { useLocale } from "@/use-locale";
import type { Sample } from "./sample-days";

async function writeSample(): Promise<{ reader: Reader; contents: Contents }> {
  const [{ Reader }, { sampleFile }] = await Promise.all([import("@/engine/client"), import("@/sample-file")]);
  const reader = new Reader();
  const contents = (await reader.ask("open", { files: [sampleFile()], order: "dmy" })) as Contents;
  return { reader, contents };
}

const endOf = (ready?: ReturnType<typeof writeSample>) => void ready?.then(({ reader }) => reader.end()).catch(() => undefined);

/** `desk` hands out a worker that holds the sample, started when somebody needs it. */
export function useSample(english: Sample): { sample: Sample; language: string; desk: () => Promise<Reader> } {
  const language = useLocale();
  const [local, setLocal] = useState<{ language: string; sample: Sample }>();
  const held = useRef<{ language: string; ready: ReturnType<typeof writeSample> } | undefined>(undefined);

  const open = useCallback(() => {
    if (held.current?.language !== language) {
      endOf(held.current?.ready);
      held.current = { language, ready: writeSample() };
    }
    return held.current.ready;
  }, [language]);
  const desk = useCallback(async () => (await open()).reader, [open]);

  useEffect(() => {
    if (language === "en") return;
    let active = true;
    void (async () => {
      try {
        const { reader, contents } = await open();
        const days = { first: contents.first, last: contents.last };
        const { halvesOf } = await import("@/engine/findings");
        const figures = await reader.ask("measure", { days, sides: halvesOf(days) });
        if (active) setLocal({ language, sample: { contents, figures } });
      } catch {
        // The English sample stays.
      }
    })();
    return () => {
      active = false;
    };
  }, [language, open]);
  useEffect(() => () => endOf(held.current?.ready), []);
  return { sample: local?.language === language ? local.sample : english, language, desk };
}
