"use client";
import { type PointerEvent, type KeyboardEvent as ReactKeys, useEffect, useMemo, useRef, useState } from "react";
import { monthsBetween } from "@/engine/clock";
import { t } from "@/i18n";
import { inkOn } from "@/posters/palette";
import * as say from "@/posters/say";
import { Reel } from "./Reel";
import { radiusOf, turnOf } from "./reel";
import type { Winder } from "./winder";

export type Splice = { place: number; colour: string; title: string };
const height = 112;
const middle = 66;
const tall = 78;

/** How wide a day is and how many days one bar stands for, so that a tape is long but never endless. */
export function scaleOf(days: number): { day: number; bar: number } {
  const day = Math.min(24, Math.max(1.2, 4400 / days));
  return { day, bar: day >= 5 ? 1 : day * 7 >= 5 ? 7 : 30 };
}

const boxes = (list: readonly (readonly [number, number, number, number])[]) => list.map(([x, y, w, h]) => `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`).join("");

type Props = {
  winder: Winder;
  /** Day the tape begins with, counted from 1970, and the messages of each day. */
  first: number;
  perDay: readonly number[];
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
export function TapeWindow({ winder, first, perDay, splices, hits, describe, cut, onSpace }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const strip = useRef<SVGSVGElement>(null);
  const days = perDay.length;
  const { day: scale, bar } = scaleOf(days);
  const width = days * scale;
  // The first picture is in the markup. After that the tape moves without React.
  const [start] = useState(winder.position);
  const drag = useRef<{ x: number; position: number; at: number; last: number; speed: number; moved: boolean } | undefined>(undefined);
  const speech = useRef(describe);
  useEffect(() => {
    speech.current = describe;
  });

  const { waves, inks, months } = useMemo(() => {
    const list: { x: number; w: number; count: number }[] = [];
    for (let from = 0; from < days; from += bar) {
      let count = 0;
      for (let at = from; at < Math.min(days, from + bar); at += 1) count += perDay[at];
      list.push({ x: from * scale, w: Math.min(bar, days - from) * scale, count });
    }
    // Measured against a loud day, not the loudest, or the others would vanish.
    const loud = Math.max(1, [...list].sort((a, b) => a.count - b.count)[Math.floor(list.length * 0.98)]?.count ?? 1);
    const shapes = list.filter(({ count }) => count).map(({ x, w, count }) => {
      const size = Math.max(4, tall * Math.min(1, (count / loud) ** 0.62));
      return [x + w * 0.2, middle - size / 2, w * 0.6, size] as const;
    });
    const covered = splices.map(({ place, colour }) => {
      const from = place * scale - 14;
      return { place, colour, from, d: boxes(shapes.filter(([x, , w]) => x + w / 2 > from && x + w / 2 < from + 28)) };
    });
    const names = monthsBetween(first, first + days - 1)
      .map((one) => ({ ...one, x: Math.max(0, one.day - first) * scale }))
      .filter((one, index, all) => index === all.length - 1 || all[index + 1].x - one.x > (scale < 2.4 ? 60 : 40));
    return { waves: boxes(shapes), inks: covered, months: names };
  }, [perDay, days, bar, scale, splices, first]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const reels = [...element.querySelectorAll<SVGSVGElement>(".reel")].map((reel) => ({
      left: reel.classList.contains("left"),
      pack: reel.querySelector("[data-pack]"),
      hub: reel.querySelector("[data-hub]"),
      rings: [...reel.querySelectorAll("[data-ring]")].map((ring) => ({ ring, at: Number(ring.getAttribute("data-ring")) })),
    }));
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
      const today = Math.floor(position);
      if (today !== spoken) {
        spoken = today;
        element.setAttribute("aria-valuenow", String(today + 1));
        element.setAttribute("aria-valuetext", speech.current(position));
      }
    };
    place(winder.position);
    return winder.watch(place);
  }, [winder, days, scale, splices]);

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
    const box = event.currentTarget.getBoundingClientRect();
    // A tap winds to the place that was tapped.
    if (!hand.moved) winder.wind(winder.settling(winder.position + (event.clientX - box.left - box.width / 2) / scale, 16 / scale));
    else winder.release(event.timeStamp - hand.at > 90 ? 0 : hand.speed);
  };
  const press = (event: ReactKeys<HTMLDivElement>) => {
    const here = winder.position;
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key] as 1 | -1 | undefined;
    let next: number | undefined;
    if (by) next = event.shiftKey ? winder.settling(Math.floor(here) + 0.5 + by, 0.1) : winder.beside(by);
    else if (event.key === "PageDown" || event.key === "PageUp") next = winder.settling(here + (event.key === "PageUp" ? 30 : -30), 3);
    else if (event.key === "Home") next = 0.5;
    else if (event.key === "End") next = days - 0.5;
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
        {months.map(({ day, month, x, year }) => (
          <text key={day} x={x + 6} y="20" className="strip-month">
            {month === 0 || day <= first ? `${say.month(day, "short")} ${year}` : say.month(day, "short")}
          </text>
        ))}
        <path className="strip-ticks" d={months.map(({ x }) => `M${(x + 0.75).toFixed(1)} 6v${height - 12}`).join("")} />
        <path className="strip-waves" d={waves} />
        {inks.map(({ place, colour, from, d }) => (
          <g key={place}>
            <path d={`M${(from + 7).toFixed(1)} 0h28l-14 ${height}h-28z`} fill={colour} />
            <path d={d} fill={inkOn(colour)} />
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
      <span className="playhead" aria-hidden="true" />
    </div>
  );
}
