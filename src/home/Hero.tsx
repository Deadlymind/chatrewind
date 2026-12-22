"use client";
import { Download, FolderOpen } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Counter } from "@/deck/Counter";
import { describe } from "@/deck/describe";
import { type Shown, Stage } from "@/deck/Stage";
import { showPosters, splicesOf } from "@/deck/shown";
import { scaleOf, TapeWindow } from "@/deck/TapeWindow";
import { Transport } from "@/deck/Transport";
import { useFocus, useWinder } from "@/deck/useWinder";
import type { Winder } from "@/deck/winder";
import { plural, rtl, t } from "@/i18n";
import { copy, fileName, save, toast } from "@/kit";
import { paintPoster } from "@/posters/print";
import * as say from "@/posters/say";
import { drawDay, type Figures, type Look, type TrackId } from "@/posters/scenes";
import { stopsOf, tracks } from "@/posters/tracks";
import "@/deck/deck.css";
import "./hero.css";

/** What the club's year has to show. The two parts have a section of their own further down. */
const wanted: TrackId[] = ["week", "night", "emoji", "silence", "first", "starter", "hour", "words", "day", "streak", "total"];

export function Hero({ figures, letters, pick }: { figures: Figures; letters: string; pick: () => void }) {
  const right = rtl();
  const { look, posters, splices, places } = useMemo(() => {
    const look: Look = { format: "portrait", names: true, words: true, dates: true, nicknames: {}, signed: true, rtl: right };
    const posters = showPosters(figures, look, stopsOf(figures, look, wanted, 44 / scaleOf(figures.perDay.length).day));
    return { look, posters, splices: splicesOf(posters), places: posters.map(({ place }) => place) };
    // biome-ignore lint/correctness/useExhaustiveDependencies: another language or a late font changes the lines on the posters
  }, [figures, right, letters]);
  const last = places[places.length - 1];
  const winder = useWinder(figures.perDay.length, places, last);
  useEffect(() => {
    winder.load(figures.perDay.length, places);
  }, [winder, figures, places]);

  // One movement on arrival: the tape rewinds from the end of the year to the hour in which the club got lost.
  useEffect(() => {
    const timer = setTimeout(() => {
      const goal = posters.find(({ track }) => track === "hour")?.place;
      if (goal !== undefined && winder.mode === "still" && winder.position === last) winder.wind(goal, 0.95);
    }, 160);
    return () => clearTimeout(timer);
    // biome-ignore lint/correctness/useExhaustiveDependencies: only once, on arrival
  }, []);

  const speak = useCallback((position: number) => describe(figures, posters, position), [figures, posters]);
  return (
    <section className="hero">
      <div className="hero-words">
        <h1>Rewind the group chat</h1>
        <p className="hero-text">Open an exported chat and its year runs past on tape: the busiest hour, the longest silence, who always answers first. Stop at the good parts and save them as posters.</p>
        <div className="hero-actions">
          <button type="button" className="key main large" onClick={pick}>
            <FolderOpen size={21} aria-hidden="true" />
            Open your chat
          </button>
          <a
            className="hero-sample"
            href="/editor/"
            onClick={(event) => {
              // The workspace begins where the tape stands now.
              const poster = posters.find(({ place }) => place === winder.focus);
              event.currentTarget.href = poster ? `/editor/?poster=${poster.track}` : `/editor/?day=${Math.floor(winder.focus) + 1}`;
            }}
          >
            Try it with this hiking club
          </a>
        </div>
        <p className="hero-note">Your phone writes the file, this page reads it. Nobody else does.</p>
      </div>
      <Stage winder={winder} figures={figures} look={look} posters={posters} />
      <Panel winder={winder} figures={figures} posters={posters} look={look} />
      <TapeWindow winder={winder} first={figures.first} days={figures.perDay.length} bars={figures.bars} splices={splices} describe={speak} />
    </section>
  );
}

function Panel({ winder, figures, look, posters }: { winder: Winder; figures: Figures; look: Look; posters: readonly Shown[] }) {
  // The words are about the place the tape is running to, so they can be read while it runs.
  const focus = useFocus(winder);
  const [busy, setBusy] = useState(false);
  const day = Math.min(figures.perDay.length - 1, Math.floor(focus));
  const poster = posters.find(({ place }) => Math.abs(place - focus) < 0.3);
  const count = figures.perDay[day] ?? 0;
  const make = () => paintPoster(poster ? poster.scene : drawDay(figures, look, figures.first + day));
  const store = async () => {
    if (busy) return;
    setBusy(true);
    try {
      save(await make(), fileName(poster ? poster.title : say.date(figures.first + day), "png"));
    } catch {
      toast.error(t("The picture could not be made."), { action: { label: t("Copy it instead"), onClick: () => void copy(make(), t("Copied the poster")) } });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="hero-panel">
      <div className="hero-deck">
        <Counter winder={winder} />
        <Transport winder={winder} />
      </div>
      <button type="button" className="key hero-save" onClick={store} aria-disabled={busy}>
        <Download size={19} aria-hidden="true" />
        Save this poster
      </button>
      <div className="hero-why">
        <h2>{poster ? poster.title : count ? t("An ordinary day") : t("A quiet day")}</h2>
        <p>
          {poster
            ? tracks[poster.track].means(figures)
            : count
              ? plural(count, "{number} message. Wind on to the next good part.", "{number} messages. Wind on to the next good part.", { number: say.number(count) })
              : t("Nobody wrote anything. That happens too.")}
        </p>
      </div>
    </div>
  );
}
