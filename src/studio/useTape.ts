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
type Measured = { period: Period; compare: Compare };
const whole: Measured = { period: "all", compare: { kind: "halves" } };
const problemOf = (error: unknown, loaded: Loaded): Problem => ({
  text: error instanceof ReadError ? error.text : label("The chat could not be read. Try a smaller part of it."),
  columns: error instanceof ReadError ? error.columns : undefined,
  loaded,
});

export function useTape(english: Sample) {
  const { sample, language, desk: sampleDesk } = useSample(english);
  const [chat, setChat] = useState<Chat>();
  /** What was asked for. The figures follow as soon as they have been counted. */
  const [{ period, compare }, setWanted] = useState(whole);
  const [reading, setReading] = useState<Busy>();
  const [measuring, setMeasuring] = useState<Busy>();
  const [problem, setProblem] = useState<Problem>();
  const [choices, setChoices] = useState<Loaded & { list: Choice[] }>();
  /** The sample with another cut. It is dropped when the sample itself changes. */
  const [cut, setCut] = useState<{ of: Figures; parts: [Part, Part] }>();
  /** The reader that holds the chat on the tape, and the one that is still reading another file. */
  const reader = useRef<Reader | undefined>(undefined);
  const coming = useRef<Reader | undefined>(undefined);
  /** What the figures on the tape were counted for. Whoever cancels goes back to it. */
  const settled = useRef(whole);
  /** Counts the measurements, so that a late answer to an old question is dropped. */
  const turn = useRef(0);

  useEffect(
    () => () => {
      reader.current?.end();
      coming.current?.end();
    },
    [],
  );

  const contents = chat?.contents ?? sample.contents;
  const figures = useMemo(() => chat?.figures ?? (cut?.of === sample.figures ? { ...sample.figures, parts: cut.parts } : sample.figures), [chat, cut, sample.figures]);
  const desk = useCallback((): Promise<Reader> => (reader.current ? Promise.resolve(reader.current) : sampleDesk()), [sampleDesk]);

  const newest = useRef(desk);
  useEffect(() => {
    newest.current = desk;
  });

  /** Reads files. The chat that is open stays until the new one is ready. */
  const open = useCallback(async (loaded: Loaded, wanted: Partial<Measured> = {}): Promise<Contents | undefined> => {
    // Another file, or the same once more: whatever was still being read is given up.
    coming.current?.end();
    const fresh = new Reader();
    coming.current = fresh;
    const stillWanted = () => coming.current === fresh;
    setProblem(undefined);
    setChoices(undefined);
    setReading({ doing: "reading" });
    try {
      const answer = await fresh.ask("open", { files: loaded.files, ...loaded.way }, (done) => stillWanted() && setReading({ doing: "reading", done }));
      if (!stillWanted()) return undefined;
      if ("choices" in answer) {
        setChoices({ ...loaded, list: answer.choices });
        return undefined;
      }
      const next: Measured = { period: wanted.period ?? firstPeriod(answer), compare: wanted.compare ?? whole.compare };
      const days = daysOfPeriod(next.period, answer);
      const measured = await fresh.ask("measure", { days, sides: sidesOf(next.compare, days, answer) }, (done) => stillWanted() && setReading({ doing: "measuring", done }));
      if (!stillWanted()) return undefined;
      // The new chat takes the place of the old one, and of whatever was being counted in it.
      coming.current = undefined;
      turn.current += 1;
      reader.current?.end();
      reader.current = fresh;
      settled.current = next;
      setWanted(next);
      setChat({ ...loaded, contents: answer, figures: measured });
      setReading(undefined);
      setMeasuring(undefined);
      return answer;
    } catch (error) {
      if (stillWanted()) setProblem(problemOf(error, loaded));
      return undefined;
    } finally {
      if (stillWanted()) {
        coming.current = undefined;
        fresh.end();
        setReading(undefined);
      }
    }
  }, []);

  /** Measures another stretch, or compares two others. */
  const measure = useCallback(
    async (nextPeriod: Period, nextCompare: Compare) => {
      turn.current += 1;
      const mine = turn.current;
      const days = daysOfPeriod(nextPeriod, contents);
      const sides = sidesOf(nextCompare, days, contents);
      const next: Measured = { period: nextPeriod, compare: nextCompare };
      const samePeriod = nextPeriod === settled.current.period;
      setWanted(next);
      setMeasuring(samePeriod ? undefined : { doing: "measuring" });
      try {
        if (samePeriod && sides) {
          const parts = await (await desk()).ask("compare", { sides });
          if (mine !== turn.current) return;
          if (chat) setChat((now) => now && { ...now, figures: { ...now.figures, parts } });
          else setCut({ of: sample.figures, parts });
        } else if (!samePeriod) {
          const measured = await (await desk()).ask("measure", { days, sides }, (done) => mine === turn.current && setMeasuring({ doing: "measuring", done }));
          if (mine !== turn.current) return;
          setChat((now) => now && { ...now, figures: measured });
        }
        settled.current = next;
      } catch (error) {
        if (mine !== turn.current) return;
        // The sample is just being written in another language, and is measured again when it is there.
        if (!chat && newest.current !== desk) return;
        setWanted(settled.current);
        if (chat) setProblem(problemOf(error, chat));
      } finally {
        if (mine === turn.current) setMeasuring(undefined);
      }
    },
    [contents, desk, chat, sample.figures],
  );

  // The sample in another language has other words: a cut that was made in it is measured once more.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the sample itself has changed
  useEffect(() => {
    if (!chat && compare.kind !== "halves") void measure(period, compare);
  }, [sample.figures]);

  /** Takes the chat out of the memory and puts the sample back. */
  const eject = useCallback(() => {
    turn.current += 1;
    reader.current?.end();
    reader.current = undefined;
    coming.current?.end();
    coming.current = undefined;
    settled.current = whole;
    setWanted(whole);
    setChat(undefined);
    setReading(undefined);
    setMeasuring(undefined);
    setProblem(undefined);
    setCut(undefined);
  }, []);

  const ask = useCallback(async <K extends "search" | "read" | "placeAt">(name: K, question: Asks[K]["ask"]): Promise<Asks[K]["answer"]> => (await desk()).ask(name, question), [desk]);

  /** Gives up what takes too long: the file that is being read, or else the period that is being counted. */
  const stop = useCallback(() => {
    if (coming.current) {
      coming.current.end();
      coming.current = undefined;
      setReading(undefined);
      return;
    }
    turn.current += 1;
    setMeasuring(undefined);
    setWanted(settled.current);
  }, []);

  return { contents, figures, language, chat, period, compare, busy: reading ?? measuring, problem, choices, open, measure, eject, ask, stop, dismiss: () => setProblem(undefined), leave: () => setChoices(undefined) };
}
export type Tape = ReturnType<typeof useTape>;
