"use client";
import { type CSSProperties, type PointerEvent, type ReactNode, startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { Scene } from "@/posters/sheet";
import { Poster } from "@/posters/Poster";
import * as say from "@/posters/say";
import { drawDay, type Figures, type Look, type TrackId } from "@/posters/scenes";
import { sideways, useFinger } from "./finger";
import { scaleOf } from "./TapeWindow";
import { useAtStop, useDay, useMode } from "./useWinder";
import type { Winder } from "./winder";

/** A poster with everything that is said about it, and its place on the tape. */
export type Shown = { track: TrackId; place: number; title: string; says: string; scene: Scene };

/** How far a poster stands out of the tape: 1 at its place, 0 half-way to the next one. */
function riseOf(position: number, place: number, before: number | undefined, after: number | undefined, grain = 1): number {
  const away = position - place;
  const beside = away < 0 ? before : after;
  const reach = Math.min(9 * grain, beside === undefined ? 9 * grain : Math.abs(beside - place) / 2);
  const left = Math.min(1, Math.max(0, 1.32 - (1.32 * Math.abs(away)) / reach));
  return 1 - (1 - left) ** 3;
}

const lowered: CSSProperties = { transform: "translateY(103%)", visibility: "hidden" };

type Props = {
  winder: Winder;
  figures: Figures;
  look: Look;
  posters: readonly Shown[];
  /** What a swipe across the poster does. Without it the tape goes to the good part beside this one. */
  leaf?: (by: 1 | -1) => void;
  children?: ReactNode;
};

/**
 * The posters come out of the slot above the tape window. Which one, and how far, follows from the
 * position of the tape alone. The first is in the markup; the others are added when there is time.
 */
export function Stage({ winder, figures, look, posters, leaf, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useFinger(box, sideways);
  const hand = useRef<{ x: number; position: number; moved: boolean } | undefined>(undefined);
  const scale = scaleOf(figures.perDay.length, figures.bars.size).day;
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
        const up = riseOf(position, place, list[index - 1]?.place, list[index + 1]?.place, winder.grain);
        poster.style.transform = `translateY(${((1 - up) * 103).toFixed(2)}%)`;
        poster.style.visibility = up > 0.001 ? "visible" : "hidden";
        poster.ariaHidden = Math.abs(position - place) > 0.3 * winder.grain ? "true" : null;
      });
    };
    show(winder.position);
    return winder.watch(show);
  }, [winder, posters, all]);

  // A poster can be pushed aside like the tape. Letting go brings the next one.
  const down = (event: PointerEvent) => {
    if (!event.button && event.target instanceof Element && event.target.closest(".rise")) hand.current = { x: event.clientX, position: winder.position, moved: false };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = hand.current;
    if (!held) return;
    const way = event.clientX - held.x;
    if (!held.moved) {
      if (Math.abs(way) < 8) return;
      held.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      winder.hold();
    }
    winder.drag(held.position - way / scale);
  };
  const up = (event: PointerEvent) => {
    const held = hand.current;
    hand.current = undefined;
    if (!held?.moved) return;
    const way = event.clientX - held.x;
    // A finger that went on to scroll the page brings no other poster.
    const by = event.type === "pointercancel" ? undefined : way < -36 ? 1 : way > 36 ? -1 : undefined;
    if (by && leaf) leaf(by);
    else winder.wind((by && winder.beside(by, held.position)) ?? held.position);
  };

  return (
    <div className="stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {posters.map(({ track, place, title, says, scene }) =>
        all || place === start ? (
          <div key={track} className="rise" data-place={place} data-track={track} style={place === start ? undefined : lowered}>
            <Poster scene={scene} label={`${title}: ${says}`} />
          </div>
        ) : null,
      )}
      <OtherDay winder={winder} figures={figures} look={look} />
      {children}
    </div>
  );
}

/** Whoever stops between the good parts gets that day. It covers a neighbour that still stands there. */
function OtherDay({ winder, figures, look }: { winder: Winder; figures: Figures; look: Look }) {
  const here = useDay(winder);
  const mode = useMode(winder);
  const stop = useAtStop(winder);
  const up = mode === "still" && !stop;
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
