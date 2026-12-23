"use client";
import { type PointerEvent, type KeyboardEvent as ReactKeys, useEffect, useId, useMemo, useRef, useState } from "react";
import { monthsBetween } from "@/engine/clock";
import { t } from "@/i18n";
import { inkOn } from "@/posters/palette";
import * as say from "@/posters/say";
import { sideways, useFinger } from "./finger";
import { Reel } from "./Reel";
import { full, radiusOf, turnOf } from "./winding";
import type { Winder } from "./winder";

/** A coloured piece that is let into the tape. The last one can go on for ever: with it the tape ends. */
export type Splice = { place: number; colour: string; title: string; end?: boolean };
/** The leader before and behind the tape is longer than half of any screen. */
const leader = 2600;
const height = 112;
const middle = 66;
const tall = 78;
/** The lower edge of the names of the months, measured from the upper edge of the window. */
const line = 28;

/** How wide a day is, and how many of the given bars are drawn as one, so that a tape is long but never endless. */
export function scaleOf(days: number, size = 1): { day: number; bar: number } {
  const day = Math.max(1.2, Math.min(24 / size, 4400 / days));
  return { day, bar: day * size >= 5 ? 1 : day * 7 >= 5 ? 7 : 30 };
}

/** What stands on the tape: months, or days and hours when there are few of them. */
function marksOf(first: number, days: number, scale: number): { at: number; text: string }[] {
  if (days >= 45) return monthsBetween(first, first + days - 1).map(({ day, month, year }, index) => ({ at: Math.max(0, day - first), text: `${say.month(day, "short")}${month === 0 || index === 0 ? ` ${year}` : ""}` }));
  if (days >= 4) return Array.from({ length: days }, (_, index) => ({ at: index, text: say.shortDate(first + index) }));
  const step = scale >= 1400 ? 1 : 3;
  return Array.from({ length: Math.ceil((days * 24) / step) }, (_, index) => ({ at: (index * step) / 24, text: (index * step) % 24 ? say.hour((index * step) % 24) : say.shortDate(first + (index * step) / 24) }));
}

const boxes = (list: readonly (readonly [number, number, number, number])[]) => list.map(([x, y, w, h]) => `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`).join("");

type Props = {
  winder: Winder;
  /** Day the tape begins with, counted from 1970, how many follow, and the messages in equal steps. */
  first: number;
  days: number;
  bars: { size: number; counts: readonly number[] };
  splices: readonly Splice[];
  /** Days with a search hit. */
  hits?: ReadonlyMap<number, number>;
  /** What a screen reader says about a position. */
  describe: (position: number) => string;
  /** The day at which the tape is cut in two, if it is. */
  cut?: number;
  /** What the space bar does while the tape has the focus. It plays the tape if nothing else is said. */
  onSpace?: () => void;
};

/** The window of the cassette: two reels, the tape between them, and the playhead in the middle. */
export function TapeWindow({ winder, first, days, bars, splices, hits, describe, cut, onSpace }: Props) {
  const own = useId();
  const root = useRef<HTMLDivElement>(null);
  useFinger(root, sideways);
  const strip = useRef<SVGSVGElement>(null);
  const { day: scale, bar } = scaleOf(days, bars.size);
  const width = days * scale;
  // The first picture is in the markup. After that the tape moves without React.
  const [start] = useState(winder.position);
  const drag = useRef<{ x: number; position: number; at: number; last: number; speed: number; moved: boolean } | undefined>(undefined);
  const speech = useRef(describe);
  useEffect(() => {
    speech.current = describe;
  });

  const { waves, inks, marks } = useMemo(() => {
    const { size: step, counts } = bars;
    const list: { x: number; w: number; count: number }[] = [];
    for (let from = 0; from < counts.length; from += bar) {
      let count = 0;
      for (let at = from; at < Math.min(counts.length, from + bar); at += 1) count += counts[at];
      list.push({ x: from * step * scale, w: Math.min(bar, counts.length - from) * step * scale, count });
    }
    // Measured against a loud day, not the loudest, or the others would vanish.
    const loud = Math.max(1, [...list].sort((a, b) => a.count - b.count)[Math.floor(list.length * 0.98)]?.count ?? 1);
    const shapes = list.filter(({ count }) => count).map(({ x, w, count }) => {
      const size = Math.max(4, tall * Math.min(1, (count / loud) ** 0.62));
      return [x + w * 0.2, middle - size / 2, w * 0.6, size] as const;
    });
    // A name that would run into the next one is left out, together with its line.
    let free = 0;
    const names = marksOf(first, days, scale).flatMap(({ at, text }) => {
      const x = at * scale;
      if (x < free) return [];
      free = x + 22 + text.length * 8;
      return [{ x, text, end: free }];
    });
    const covered = splices.map(({ place, colour, end }) => {
      const from = place * scale - 14;
      const to = end ? days * scale + leader : from + 28;
      return {
        place,
        colour,
        shape: `M${(from + 7).toFixed(1)} 0H${(to + 7).toFixed(1)}L${(to - 7).toFixed(1)} ${height}H${(from - 7).toFixed(1)}z`,
        d: boxes(shapes.filter(([x, , w]) => x + w / 2 > from && x + w / 2 < to)),
        // The month below it is read on it as well, in the same ink as the bars. Behind the end there is none.
        under: names.filter(({ x, end: until }) => until > from && x < (end ? from : to + 7)),
      };
    });
    return { waves: boxes(shapes), inks: covered, marks: names };
  }, [bars, days, bar, scale, splices, first]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const reels = [...element.querySelectorAll<SVGSVGElement>(".reel")].map((reel) => ({
      left: reel.classList.contains("left"),
      pack: reel.querySelector("[data-pack]"),
      hub: reel.querySelector("[data-hub]"),
      rings: [...reel.querySelectorAll("[data-ring]")].map((ring) => ({ ring, at: Number(ring.getAttribute("data-ring")) })),
    }));
    const sign = element.querySelector(".playhead b");
    const months = [...element.querySelectorAll<SVGTextElement>(".strip-month")].map((name) => ({ name, from: Number(name.getAttribute("x")), long: 0, seen: name.style.opacity !== "0" }));
    // Half of the window, and where the reels stand in it. A small window has small ones.
    let [half, hubX, hubY, zoom] = [0, 0, 0, 0];
    const measure = () => {
      const [whole, reel] = [element.getBoundingClientRect(), element.querySelector(".reel.left")?.getBoundingClientRect()];
      if (!reel) return;
      half = whole.width / 2;
      [hubX, hubY, zoom] = [(reel.left + reel.right) / 2 - whole.left, (reel.top + reel.bottom) / 2 - whole.top, reel.width / (2 * full)];
      for (const month of months) month.long = month.name.getComputedTextLength();
    };
    /** The width that a reel takes away at the height of the names. Its edge is five wide. */
    const taken = (part: number) => hubX + Math.sqrt(Math.max(0, ((radiusOf(part) + 2.5) * zoom) ** 2 - (hubY - line) ** 2)) + 3;
    let dated = -1;
    let spoken = -1;
    const place = (position: number) => {
      strip.current?.style.setProperty("transform", `translate3d(${(-position * scale).toFixed(2)}px,0,0)`);
      const done = position / days;
      for (const { left, pack, hub, rings } of reels) {
        const part = left ? done : 1 - done;
        pack?.setAttribute("r", radiusOf(part).toFixed(2));
        hub?.setAttribute("transform", `rotate(${((left ? -1 : 1) * turnOf(part, days * 40)).toFixed(1)})`);
        for (const { ring, at } of rings) ring.setAttribute("opacity", at <= part ? "1" : "0");
      }
      // A name that runs under a reel goes as a whole: half a month cannot be read.
      const [before, after] = [taken(done), 2 * half - taken(1 - done)];
      for (const month of months) {
        const left = half + month.from - position * scale;
        const seen = left >= before && left + month.long <= after;
        if (seen === month.seen) continue;
        month.seen = seen;
        month.name.style.opacity = seen ? "" : "0";
      }
      const today = Math.floor(position);
      if (today !== dated) {
        dated = today;
        if (sign) sign.textContent = say.date(first + today, true);
      }
      // Whoever listens is told where the tape has come to rest, and not every day it runs past.
      if (position !== spoken && (winder.mode === "still" || winder.stops.includes(position))) {
        spoken = position;
        element.setAttribute("aria-valuenow", String(today + 1));
        element.setAttribute("aria-valuetext", speech.current(position));
      }
    };
    const again = () => {
      measure();
      place(winder.position);
    };
    again();
    const room = new ResizeObserver(again);
    room.observe(element);
    const leave = winder.watch(place);
    return () => {
      room.disconnect();
      leave();
    };
  }, [winder, first, days, scale, splices, marks]);

  // Sideways on a touchpad moves the tape and not the page.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const roll = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      if (winder.mode !== "held") winder.hold();
      winder.drag(winder.position + event.deltaX / scale);
      clearTimeout(rest);
      rest = setTimeout(() => winder.release(0), 140);
    };
    element.addEventListener("wheel", roll, { passive: false });
    return () => {
      clearTimeout(rest);
      element.removeEventListener("wheel", roll);
    };
  }, [winder, scale]);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, position: winder.position, at: event.timeStamp, last: event.clientX, speed: 0, moved: false };
    winder.hold();
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const hand = drag.current;
    if (!hand) return;
    if (Math.abs(event.clientX - hand.x) > 4) hand.moved = true;
    const time = Math.max(1, event.timeStamp - hand.at) / 1000;
    const speed = -(event.clientX - hand.last) / scale / time;
    hand.speed += (speed - hand.speed) * Math.min(1, time * 28);
    hand.last = event.clientX;
    hand.at = event.timeStamp;
    if (hand.moved) winder.drag(hand.position - (event.clientX - hand.x) / scale);
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const hand = drag.current;
    drag.current = undefined;
    if (!hand) return;
    // The finger went on to scroll the page: the tape stays where it was taken hold of.
    if (event.type === "pointercancel") {
      winder.wind(winder.settling(hand.position, 0.1));
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    // A tap winds to the place that was tapped.
    if (!hand.moved) winder.wind(winder.settling(winder.position + (event.clientX - box.left - box.width / 2) / scale, 16 / scale / winder.grain));
    else winder.release(event.timeStamp - hand.at > 90 ? 0 : hand.speed);
  };
  const press = (event: ReactKeys<HTMLDivElement>) => {
    const here = winder.position;
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key] as 1 | -1 | undefined;
    let next: number | undefined;
    if (by) next = event.shiftKey ? winder.settling(here + by * winder.grain, 0.1) : winder.beside(by);
    else if (event.key === "PageDown" || event.key === "PageUp") next = winder.settling(here + (event.key === "PageUp" ? 30 : -30) * winder.grain, 3);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = days;
    else if (event.key === " ") {
      event.preventDefault();
      if (onSpace) onSpace();
      else if (winder.playing) winder.stop();
      else winder.play();
      return;
    } else return;
    event.preventDefault();
    if (next !== undefined) winder.wind(next, event.shiftKey ? 0.12 : undefined);
  };

  const rings = (side: "left" | "right") => splices.map(({ place, colour }) => ({ at: side === "left" ? place / days : 1 - place / days, colour }));
  return (
    <div
      ref={root}
      className="window"
      role="slider"
      tabIndex={0}
      aria-label={t("Position on the tape")}
      aria-valuemin={1}
      aria-valuemax={days}
      aria-valuenow={Math.floor(start) + 1}
      aria-valuetext={describe(start)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={press}
    >
      <svg ref={strip} className="strip" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ transform: `translate3d(${(-start * scale).toFixed(2)}px,0,0)` }}>
        <rect className="strip-tape" width={width} height={height} />
        {marks.map(({ x, text }) => (
          <text key={x} x={x + 6} y="20" className="strip-month">
            {text}
          </text>
        ))}
        <path className="strip-ticks" d={marks.map(({ x }) => `M${(x + 0.75).toFixed(1)} 6v${height - 12}`).join("")} />
        <path className="strip-waves" d={waves} />
        <path className="strip-leader" d={`M7 0H${-leader}V${height}H-7z${splices.some(({ end }) => end) ? "" : `M${width + 7} 0h${leader}v${height}H${width - 7}z`}`} />
        {inks.map(({ place, colour, shape, d, under }, index) => (
          <g key={place}>
            <path d={shape} fill={colour} />
            <path d={d} fill={inkOn(colour)} />
            {under.length ? (
              <>
                <clipPath id={`${own}${index}`}>
                  <path d={shape} />
                </clipPath>
                <g clipPath={`url(#${own}${index})`}>
                  {under.map(({ x, text }) => (
                    <text key={x} x={x + 6} y="20" className="strip-month" style={{ fill: inkOn(colour) }}>
                      {text}
                    </text>
                  ))}
                </g>
              </>
            ) : null}
          </g>
        ))}
        {hits
          ? [...hits].map(([day, count]) => {
              const x = (day - first + 0.5) * scale;
              const size = Math.min(9, 4 + count);
              return <path key={day} className="strip-hit" d={`M${x.toFixed(1)} ${height - 2}l${-size} ${-size * 1.5}h${2 * size}z`} />;
            })
          : null}
        {cut === undefined ? null : <path className="strip-cut" d={`M${((cut - first) * scale).toFixed(1)} 0v${height}`} />}
      </svg>
      <Reel side="left" part={start / days} rings={rings("left")} />
      <Reel side="right" part={1 - start / days} rings={rings("right")} />
      <span className="playhead" aria-hidden="true">
        <b>{say.date(first + Math.min(days - 1, Math.floor(start)), true)}</b>
      </span>
    </div>
  );
}
