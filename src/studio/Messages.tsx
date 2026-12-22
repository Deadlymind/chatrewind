"use client";
import { ArrowLeft, Search } from "lucide-react";
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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

function marked({ text, marks }: Hit): ReactNode {
  if (!marks.length) return text;
  let at = 0;
  const pieces: ReactNode[] = [];
  for (const [from, to] of marks) {
    pieces.push(text.slice(at, from), <mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  }
  pieces.push(text.slice(at));
  return pieces;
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
  const list = useRef<HTMLDivElement>(null);
  const days: Days = { first: figures.first, last: figures.last };
  const { first, last } = days;
  const searching = query.trim() !== "";

  // Asks after the last letter, not after every one of them.
  useEffect(() => {
    if (!searching) {
      setFound(undefined);
      setHits(undefined);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const answer = await ask("search", { query, days: { first, last }, who });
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
  }, [query, searching, who, first, last, ask, setHits, contents]);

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
        const from = here === undefined ? await ask("placeAt", { at: moment }) : Math.max(0, here - 4);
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
  }, [open, searching, here, moment, ask, load, contents]);

  const more = async () => {
    if (!lines) return;
    const next = await load(lines.at + lines.hits.length).catch(() => undefined);
    if (next) setLines({ at: lines.at, hits: [...lines.hits, ...next.hits], end: next.end });
  };

  const results = searching && here === undefined;
  const shown = results ? (found?.found.hits ?? []) : (lines?.hits ?? []);
  return (
    <section className="messages" aria-label={t("Messages")}>
      <div className="messages-search">
        <label className="search">
          <Search size={19} aria-hidden="true" />
          <span className="hidden-text">Search in the messages</span>
          <input type="search" data-search-field="" value={query} placeholder={t("Search in the messages")} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label>
          <span className="hidden-text">Written by</span>
          <select value={who ?? ""} onChange={(event) => setWho(event.target.value === "" ? undefined : Number(event.target.value))} disabled={!searching}>
            <option value="">{t("Everybody")}</option>
            {figures.people.map(({ id }) => (
              <option key={id} value={id}>
                {whoIs(figures, look, id)}
                {found ? ` (${say.number(found.found.people.find(([person]) => person === id)?.[1] ?? 0)})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="messages-state" role="status">
        {results
          ? found
            ? found.found.total
              ? found.found.total > found.found.hits.length
                ? t("{number} messages, the first {shown} are listed", { number: say.number(found.found.total), shown: say.number(found.found.hits.length) })
                : plural(found.found.total, "{number} message", "{number} messages", { number: say.number(found.found.total) })
              : t("Nobody wrote that in this period. Try a shorter word.")
            : t("Searching…")
          : here !== undefined
            ? null
            : t("From {date}, {time}", { date: say.date(dayOf(moment), true), time: say.clock(moment) })}
        {here !== undefined ? (
          <button type="button" className="key slim" onClick={() => setHere(undefined)}>
            <ArrowLeft size={17} aria-hidden="true" className="turns" />
            Back to the results
          </button>
        ) : null}
      </p>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region has to be reachable with the keyboard */}
      <div className="messages-list" ref={list} tabIndex={0} role="group" aria-label={t("Messages")} data-user-content="">
        <ol>
          {shown.map((hit, index) => {
            const day = dayOf(hit.at);
            const body = (
              <>
                <span className="message-head">
                  <b>{whoIs(figures, look, hit.who)}</b>
                  <time>{say.clock(hit.at)}</time>
                </span>
                <span className="message-text">{hit.text ? marked(hit) : <i>{kindName(hit.kind)}</i>}</span>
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
          <button type="button" className="key slim" onClick={more}>
            {t("Read on")}
          </button>
        ) : null}
      </div>
    </section>
  );
}
