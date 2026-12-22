"use client";
import { type CSSProperties, type ReactNode, startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { Scene } from "@/posters/sheet";
import { Poster } from "@/posters/Poster";
import * as say from "@/posters/say";
import { drawDay, type Figures, type Look, type TrackId } from "@/posters/scenes";
import { useDay, useMode, useStop } from "./useWinder";
import type { Winder } from "./winder";

/** A poster with everything that is said about it, and its place on the tape. */
export type Shown = { track: TrackId; place: number; title: string; says: string; scene: Scene };

/** How far a poster stands out of the tape: 1 at its place, 0 half-way to the next one. */
export function riseOf(position: number, place: number, before: number | undefined, after: number | undefined): number {
  const away = position - place;
  const beside = away < 0 ? before : after;
  const reach = Math.min(9, beside === undefined ? 9 : Math.abs(beside - place) / 2);
  const left = Math.min(1, Math.max(0, 1.32 - (1.32 * Math.abs(away)) / reach));
  return 1 - (1 - left) ** 3;
}

const down: CSSProperties = { transform: "translateY(103%)", visibility: "hidden" };

/**
 * The posters come out of the slot above the tape window. Which one, and how far, follows from the
 * position of the tape alone. The first is in the markup; the others are added when there is time.
 */
export function Stage({ winder, figures, look, posters, children }: { winder: Winder; figures: Figures; look: Look; posters: readonly Shown[]; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [start] = useState(winder.position);
  const [all, setAll] = useState(false);
  useEffect(() => {
    startTransition(() => setAll(true));
  }, []);

  useEffect(() => {
    const element = box.current;
    if (!element || !(all || posters.length)) return;
    const list = [...element.querySelectorAll<HTMLElement>("[data-place]")].map((poster) => ({ poster, place: Number(poster.dataset.place) }));
    const show = (position: number) => {
      list.forEach(({ poster, place }, index) => {
        const up = riseOf(position, place, list[index - 1]?.place, list[index + 1]?.place);
        poster.style.transform = `translateY(${((1 - up) * 103).toFixed(2)}%)`;
        poster.style.visibility = up > 0.001 ? "visible" : "hidden";
      });
    };
    show(winder.position);
    return winder.watch(show);
  }, [winder, posters, all]);

  return (
    <div className="stage" ref={box}>
      {posters.map(({ track, place, title, says, scene }) =>
        all || place === start ? (
          <div key={track} className="rise" data-place={place} data-track={track} style={place === start ? undefined : down}>
            <Poster scene={scene} label={`${title}: ${says}`} />
          </div>
        ) : null,
      )}
      <OtherDay winder={winder} figures={figures} look={look} />
      {children}
    </div>
  );
}

/** Whoever stops between the good parts gets that day. */
function OtherDay({ winder, figures, look }: { winder: Winder; figures: Figures; look: Look }) {
  const here = useDay(winder);
  const mode = useMode(winder);
  const stop = useStop(winder);
  const up = mode === "still" && stop === undefined;
  const [day, setDay] = useState(here);
  // It keeps its last day while it goes down.
  if (up && day !== here) setDay(here);
  const scene = useMemo(() => drawDay(figures, look, figures.first + Math.min(day, figures.perDay.length - 1)), [figures, look, day]);
  return (
    <div className="rise other" data-up={up || undefined} aria-hidden={!up}>
      <Poster scene={scene} label={say.date(figures.first + day, true)} />
    </div>
  );
}
