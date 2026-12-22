"use client";
// Everything around the chat itself: reading files, measuring a stretch, asking for messages. The
// chat stays in the worker; this side only knows figures and the messages that are on screen.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Reader } from "@/engine/client";
import type { Part } from "@/engine/findings";
import type { Asks, Contents } from "@/engine/protocol";
import type { Choice } from "@/engine/telegram";
import { type ColumnRole, type Columns, label, type Order, ReadError } from "@/engine/types";
import type { Figures } from "@/posters/scenes";
import type { Sample } from "@/sample-days";
import { useSample } from "@/sample-hook";
import { type Compare, daysOfPeriod, firstPeriod, type Period, sidesOf } from "./period";

export type Way = { order: Order; columns?: ColumnRole[]; pick?: number };
export type Loaded = { files: File[]; way: Way };
export type Busy = { doing: "reading" | "measuring"; done?: number };
export type Problem = { text: string; columns?: Columns; loaded: Loaded };

type Chat = Loaded & { contents: Contents; figures: Figures };

export function useTape(english: Sample) {
  const { sample, language, desk: sampleDesk } = useSample(english);
  const [chat, setChat] = useState<Chat>();
  const [period, setPeriod] = useState<Period>("all");
  const [compare, setCompare] = useState<Compare>({ kind: "halves" });
  const [busy, setBusy] = useState<Busy>();
  const [problem, setProblem] = useState<Problem>();
  const [choices, setChoices] = useState<Loaded & { list: Choice[] }>();
  /** The sample with another cut. It is dropped when the sample itself changes. */
  const [cut, setCut] = useState<{ of: Figures; parts: [Part, Part] }>();
  const reader = useRef<Reader | undefined>(undefined);
  /** Counts the questions, so that a late answer to an old one is dropped. */
  const turn = useRef(0);

  useEffect(() => () => reader.current?.end(), []);

  const contents = chat?.contents ?? sample.contents;
  const figures = useMemo(() => chat?.figures ?? (cut?.of === sample.figures ? { ...sample.figures, parts: cut.parts } : sample.figures), [chat, cut, sample.figures]);
  const desk = useCallback((): Promise<Reader> => (reader.current ? Promise.resolve(reader.current) : sampleDesk()), [sampleDesk]);

  /** Reads files. The chat that is open stays until the new one is ready. */
  const open = useCallback(async (loaded: Loaded, wanted: { period?: Period; compare?: Compare } = {}): Promise<Contents | undefined> => {
    turn.current += 1;
    const mine = turn.current;
    const fresh = new Reader();
    setProblem(undefined);
    setChoices(undefined);
    setBusy({ doing: "reading" });
    try {
      const answer = await fresh.ask("open", { files: loaded.files, ...loaded.way }, (done) => mine === turn.current && setBusy({ doing: "reading", done }));
      if (mine !== turn.current) {
        fresh.end();
        return undefined;
      }
      if ("choices" in answer) {
        fresh.end();
        setChoices({ ...loaded, list: answer.choices });
        return undefined;
      }
      const nextPeriod = wanted.period ?? firstPeriod(answer);
      const nextCompare = wanted.compare ?? { kind: "halves" };
      const days = daysOfPeriod(nextPeriod, answer);
      const measured = await fresh.ask("measure", { days, sides: sidesOf(nextCompare, days, answer) }, (done) => mine === turn.current && setBusy({ doing: "measuring", done }));
      if (mine !== turn.current) {
        fresh.end();
        return undefined;
      }
      reader.current?.end();
      reader.current = fresh;
      setPeriod(nextPeriod);
      setCompare(nextCompare);
      setChat({ ...loaded, contents: answer, figures: measured });
      return answer;
    } catch (error) {
      fresh.end();
      if (mine === turn.current) setProblem({ text: error instanceof ReadError ? error.text : label("The chat could not be read. Try a smaller part of it."), columns: error instanceof ReadError ? error.columns : undefined, loaded });
      return undefined;
    } finally {
      if (mine === turn.current) setBusy(undefined);
    }
  }, []);

  /** Measures another stretch, or compares two others. */
  const measure = useCallback(
    async (nextPeriod: Period, nextCompare: Compare) => {
      turn.current += 1;
      const mine = turn.current;
      const days = daysOfPeriod(nextPeriod, contents);
      const sides = sidesOf(nextCompare, days, contents);
      const samePeriod = nextPeriod === period;
      setPeriod(nextPeriod);
      setCompare(nextCompare);
      if (samePeriod && !sides) return;
      setBusy(samePeriod ? undefined : { doing: "measuring" });
      try {
        const asked = await desk();
        if (samePeriod && sides) {
          const parts = await asked.ask("compare", { sides });
          if (mine !== turn.current) return;
          if (chat) setChat((now) => now && { ...now, figures: { ...now.figures, parts } });
          else setCut({ of: sample.figures, parts });
        } else {
          const measured = await asked.ask("measure", { days, sides }, (done) => mine === turn.current && setBusy({ doing: "measuring", done }));
          if (mine === turn.current) setChat((now) => now && { ...now, figures: measured });
        }
      } catch (error) {
        if (mine === turn.current && chat) setProblem({ text: error instanceof ReadError ? error.text : label("The chat could not be read. Try a smaller part of it."), loaded: chat });
      } finally {
        if (mine === turn.current) setBusy(undefined);
      }
    },
    [contents, period, desk, chat, sample.figures],
  );

  /** Takes the chat out of the memory and puts the sample back. */
  const eject = useCallback(() => {
    turn.current += 1;
    reader.current?.end();
    reader.current = undefined;
    setChat(undefined);
    setBusy(undefined);
    setProblem(undefined);
    setPeriod("all");
    setCompare({ kind: "halves" });
    setCut(undefined);
  }, []);

  const ask = useCallback(async <K extends "search" | "read" | "placeAt">(name: K, question: Asks[K]["ask"]): Promise<Asks[K]["answer"]> => (await desk()).ask(name, question), [desk]);

  const stop = useCallback(() => {
    turn.current += 1;
    setBusy(undefined);
  }, []);

  return { contents, figures, language, chat, period, compare, busy, problem, choices, open, measure, eject, ask, stop, dismiss: () => setProblem(undefined), leave: () => setChoices(undefined) };
}
export type Tape = ReturnType<typeof useTape>;
