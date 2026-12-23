"use client";
import { ArrowLeft, Search } from "lucide-react";
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { dayOf } from "@/engine/clock";
import type { Days } from "@/engine/findings";
import type { Found, Hit } from "@/engine/search";
import type { Kind } from "@/engine/types";
import { plural, t } from "@/i18n";
import * as say from "@/posters/say";
import { type Figures, type Look, whoIs } from "@/posters/scenes";
import type { Tape } from "./useTape";

const portion = 60;
/** What stands for a message without words. */
const kindName = (kind: Kind): string =>
  ({ text: "", photo: t("Photo"), video: t("Video"), voice: t("Voice message"), sticker: t("Sticker"), gif: "GIF", file: t("File"), media: t("Attachment"), contact: t("Contact"), place: t("Location"), poll: t("Poll"), call: t("Call"), deleted: t("Deleted message") })[kind];

/** What was written, with the hits marked. `cover` says what stands in place of a name as long as names are covered. */
function written({ text, marks, names }: Hit, cover?: (id: number) => string): ReactNode {
  const covered = cover ? names : [];
  if (!marks.length && !covered.length) return text;
  const edges = [...new Set([0, text.length, ...marks.flat(), ...covered.flatMap(([from, to]) => [from, to])])].filter((at) => !covered.some(([from, to]) => at > from && at < to)).sort((a, b) => a - b);
  return edges.slice(1).map((to, index) => {
    const from = edges[index];
    const name = covered.find(([start]) => start === from);
    const piece = name && cover ? <span key="name" className="message-name">{cover(name[2])}</span> : text.slice(from, to);
    return marks.some(([start, end]) => start < to && end > from) ? <mark key={from}>{piece}</mark> : <Fragment key={from}>{piece}</Fragment>;
  });
}

type Props = {
  tape: Tape;
  figures: Figures;
  look: Look;
  /** The moment the tape stands at. */
  moment: number;
  /** Whether this panel can be seen: nothing is asked for otherwise. */
  open: boolean;
  /** Winds the tape to a day. */
  go: (day: number) => void;
  /** Marks the days with a hit on the tape. */
  setHits: (hits: ReadonlyMap<number, number> | undefined) => void;
};

/** The chat itself, to read around the place where the tape stands and to search in. */
export function Messages({ tape, figures, look, moment, open, go, setHits }: Props) {
  const { ask, contents } = tape;
  const [query, setQuery] = useState("");
  const [who, setWho] = useState<number>();
  const [found, setFound] = useState<{ query: string; found: Found }>();
  const [lines, setLines] = useState<{ at: number; hits: Hit[]; end: boolean }>();
  const [here, setHere] = useState<number>();
  const list = useRef<HTMLElement>(null);
  const days: Days = { first: figures.first, last: figures.last };
  const { first, last } = days;
  const searching = query.trim() !== "";
  // Whoever wrote nothing in another period cannot be chosen there, and is not looked for either.
  const by = figures.people.some(({ id }) => id === who) ? who : undefined;
  /** A hit that was opened stays on the page when the tape is wound on. */
  const anchor = here === undefined ? moment : 0;

  // Asks after the last letter, not after every one of them.
  useEffect(() => {
    if (!searching) {
      setFound(undefined);
      setHere(undefined);
      setHits(undefined);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const answer = await ask("search", { query, days: { first, last }, who: by });
        if (!active) return;
        setFound({ query, found: answer });
        setHere(undefined);
        setHits(new Map(answer.days));
        list.current?.scrollTo({ top: 0 });
      } catch {
        if (active) setFound(undefined);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, searching, by, first, last, ask, setHits, contents]);

  const load = useCallback(
    async (from: number) => {
      const hits = await ask("read", { from, count: portion });
      return { at: from, hits, end: hits.length < portion };
    },
    [ask],
  );

  // Reads from the place where the tape stands, unless a hit was opened.
  useEffect(() => {
    if (!open || (searching && here === undefined)) return;
    let active = true;
    void (async () => {
      try {
        const from = here === undefined ? await ask("placeAt", { at: anchor }) : Math.max(0, here - 4);
        const next = await load(from);
        if (!active) return;
        setLines(next);
        list.current?.scrollTo({ top: 0 });
      } catch {
        if (active) setLines({ at: 0, hits: [], end: true });
      }
    })();
    return () => {
      active = false;
    };
  }, [open, searching, here, anchor, ask, load, contents]);

  const later = async () => {
    if (!lines) return;
    const next = await load(lines.at + lines.hits.length).catch(() => undefined);
    if (next) setLines((now) => (now === lines ? { at: lines.at, hits: [...lines.hits, ...next.hits], end: next.end } : now));
  };
  const earlier = async () => {
    if (!lines) return;
    const from = Math.max(0, lines.at - portion);
    const hits = await ask("read", { from, count: lines.at - from }).catch(() => undefined);
    const element = list.current;
    if (!hits || !element) return;
    // What is being read stays where it is, and the earlier messages stand above it.
    const below = element.scrollHeight - element.scrollTop;
    flushSync(() => setLines((now) => (now === lines ? { ...lines, at: from, hits: [...hits, ...lines.hits] } : now)));
    element.scrollTop = element.scrollHeight - below;
  };

  const results = searching && here === undefined;
  const shown = results ? (found?.found.hits ?? []) : (lines?.hits ?? []);
  const total = found?.found.total ?? 0;
  const state = !results
    ? here === undefined
      ? t("From {date}, {time}", { date: say.date(dayOf(moment), true), time: say.clock(moment) })
      : null
    : !found
      ? t("Searching…")
      : !total
        ? t("Nobody wrote that in this period. Try a shorter word.")
        : total > found.found.hits.length
          ? t("{number} messages, the first {shown} are listed", { number: say.number(total), shown: say.number(found.found.hits.length) })
          : plural(total, "{number} message", "{number} messages", { number: say.number(total) });
  return (
    <section className="messages" aria-label={t("Messages")}>
      <label className="search">
        <Search size={19} aria-hidden="true" />
        <span className="hidden-text">Search in the messages</span>
        <input type="search" data-search-field="" value={query} placeholder={t("Search")} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="messages-state">
        <p role="status">{state}</p>
        {results ? (
          <label>
            <span className="hidden-text">Written by</span>
            <select value={by ?? ""} onChange={(event) => setWho(event.target.value === "" ? undefined : Number(event.target.value))}>
              <option value="">{t("Everybody")}</option>
              {figures.people.map(({ id }) => (
                <option key={id} value={id}>
                  {whoIs(figures, look, id)}
                  {found ? ` (${say.number(found.found.people.find(([person]) => person === id)?.[1] ?? 0)})` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {here !== undefined ? (
          <button type="button" className="key slim" onClick={() => setHere(undefined)}>
            <ArrowLeft size={17} aria-hidden="true" className="turns" />
            Back to the results
          </button>
        ) : null}
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region has to be reachable with the keyboard */}
      <section className="messages-list" ref={list} tabIndex={0} aria-label={t("List of messages")} data-user-content="">
        {!results && lines && lines.at > 0 ? (
          <button type="button" className="key slim" onClick={earlier}>
            {t("Earlier messages")}
          </button>
        ) : null}
        <ol>
          {shown.map((hit, index) => {
            const day = dayOf(hit.at);
            const body = (
              <>
                <span className="message-head">
                  <b>{whoIs(figures, look, hit.who)}</b>
                  <time>{say.clock(hit.at)}</time>
                </span>
                <span className="message-text">{hit.text ? written(hit, look.names ? undefined : (id) => whoIs(figures, look, id)) : <i>{kindName(hit.kind)}</i>}</span>
              </>
            );
            return (
              <Fragment key={hit.index}>
                {index === 0 || dayOf(shown[index - 1].at) !== day ? <li className="message-day">{say.date(day, true)}</li> : null}
                <li className="message" data-here={hit.index === here || undefined}>
                  {results ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHere(hit.index);
                        go(day);
                      }}
                    >
                      {body}
                    </button>
                  ) : (
                    body
                  )}
                </li>
              </Fragment>
            );
          })}
        </ol>
        {!results && lines && !lines.end ? (
          <button type="button" className="key slim" onClick={later}>
            {t("Later messages")}
          </button>
        ) : null}
      </section>
    </section>
  );
}
