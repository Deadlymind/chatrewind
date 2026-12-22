"use client";
import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { monthsBetween } from "@/engine/clock";
import { from, useFinger } from "@/deck/finger";
import type { Reader } from "@/engine/client";
import { cutAt, type Part } from "@/engine/findings";
import { plural, t } from "@/i18n";
import * as say from "@/posters/say";
import { bundle, type Figures } from "@/posters/scenes";
import "./ring.css";

const inner = 150;
const outer = 268;
const onTheCut = from(".ring-hold");

/** The point on a circle at which a share of the whole tape stands, beginning at the top. */
const point = (part: number, radius: number): [number, number] => [radius * Math.sin(part * 2 * Math.PI), -radius * Math.cos(part * 2 * Math.PI)];

/** Counts what can be told from the days alone, at once. The rest follows from the messages. */
function countDays(figures: Figures, first: number, last: number): Pick<Part, "first" | "last" | "total" | "perDay" | "silent"> {
  const days = figures.perDay.slice(first - figures.first, last - figures.first + 1);
  const total = days.reduce((sum, count) => sum + count, 0);
  return { first, last, total, perDay: total / Math.max(1, days.length), silent: days.filter((count) => !count).length };
}

/** The days of the tape bent into a circle, with a cut that can be moved. */
function DayRing({ figures, cut, onCut }: { figures: Figures; cut: number; onCut: (day: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useFinger(box, onTheCut);
  const days = figures.perDay.length;
  const rays = useMemo(() => {
    const list = bundle(figures.perDay, 366);
    const loud = Math.max(1, [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.96)]);
    const half = (Math.PI / list.length) * 0.62;
    return list.map((count, index) => {
      const turn = ((index + 0.5) / list.length) * 2 * Math.PI;
      const far = count ? inner + 14 + (outer - inner - 14) * Math.min(1.12, Math.sqrt(count / loud)) : inner + 5;
      const at = (angle: number, radius: number) => `${(radius * Math.sin(angle)).toFixed(1)} ${(-radius * Math.cos(angle)).toFixed(1)}`;
      return { at: (index + 0.5) / list.length, d: `M${at(turn - half, inner)}L${at(turn - half, far)}L${at(turn + half, far)}L${at(turn + half, inner)}z` };
    });
  }, [figures.perDay]);
  const part = (cut - figures.first) / days;
  const months = useMemo(() => {
    const list = monthsBetween(figures.first, figures.last);
    const each = Math.ceil(list.length / 14);
    return list.filter((_, index) => index % each === 0).map((one, index, all) => ({ ...one, at: ((Math.max(figures.first, one.day) + (all[index + 1]?.day ?? figures.last)) / 2 - figures.first) / days }));
  }, [figures.first, figures.last, days]);

  const cutAtHand = (event: MouseEvent) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const turn = Math.atan2(event.clientX - rect.left - rect.width / 2, -(event.clientY - rect.top - rect.height / 2));
    const day = figures.first + Math.round(((turn + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * days);
    onCut(Math.min(figures.last, Math.max(figures.first + 1, day)));
  };
  const press = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30, Home: -days, End: days }[event.key];
    if (!step) return;
    event.preventDefault();
    onCut(Math.min(figures.last, Math.max(figures.first + 1, cut + step * (event.shiftKey ? 7 : 1))));
  };
  const [kx, ky] = point(part, outer + 30);
  return (
    <div
      ref={box}
      className="ring"
      role="slider"
      tabIndex={0}
      aria-label={t("Where the period is cut")}
      aria-valuemin={1}
      aria-valuemax={days - 1}
      aria-valuenow={cut - figures.first}
      aria-valuetext={say.date(cut, true)}
      onKeyDown={press}
      onPointerDown={(event) => {
        // A finger takes hold of the cut itself. Anywhere else it scrolls the page, or taps.
        if (event.button || (event.pointerType === "touch" && !(event.target instanceof Element && event.target.closest(".ring-hold")))) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        cutAtHand(event);
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && cutAtHand(event)}
      onClick={cutAtHand}
    >
      <svg viewBox="-340 -340 680 680" aria-hidden="true">
        <path className="ring-first" d={rays.filter((ray) => ray.at < part).map((ray) => ray.d).join("")} />
        <path className="ring-second" d={rays.filter((ray) => ray.at >= part).map((ray) => ray.d).join("")} />
        {months.map(({ day, at }) => {
          const [x, y] = point(at, outer + 40);
          return (
            <text key={day} x={x} y={y} textAnchor="middle" className="ring-month">
              {say.month(day, "short")}
            </text>
          );
        })}
        <path className="ring-start" d={`M0 ${-inner + 12}V${-outer - 20}`} />
        <path className="ring-cut" d={`M${point(part, inner - 12).join(" ")}L${kx} ${ky}`} />
        <circle className="ring-knob" cx={kx} cy={ky} r="17" />
        <path className="ring-grip" d={`M${kx - 5} ${ky - 5}v10M${kx + 5} ${ky - 5}v10`} transform={`rotate(${part * 360} ${kx} ${ky})`} />
      </svg>
      <span className="ring-hold" style={{ left: `${50 + kx / 6.8}%`, top: `${50 + ky / 6.8}%` }} />
    </div>
  );
}

/** One side of the comparison in figures. Dots mean that it is still being counted, a dash that there was too little to count. */
function Side({ part, full, side }: { part: ReturnType<typeof countDays>; full?: Part; side: "first" | "second" }) {
  return (
    <div className={`ring-side ${side}`}>
      <h3 data-user-content="">{t("{first} to {last}", { first: say.date(part.first), last: say.date(part.last) })}</h3>
      <p className="ring-total">
        <strong data-user-content="">{say.number(part.total)}</strong> <span>{plural(part.total, "message", "messages")}</span>
      </p>
      <dl>
        <div>
          <dt>A day</dt>
          <dd data-user-content="">{say.number(part.perDay, 1)}</dd>
        </div>
        <div>
          <dt>Silent days</dt>
          <dd data-user-content="">{say.number(part.silent)}</dd>
        </div>
        <div>
          <dt>Loudest at</dt>
          <dd data-user-content="">{full ? say.hour(full.hour) : "…"}</dd>
        </div>
        <div>
          <dt>Answers after</dt>
          <dd data-user-content="">{full ? (full.reply < 0 ? "–" : say.length(full.reply)) : "…"}</dd>
        </div>
        <div>
          <dt>Its word</dt>
          <dd data-user-content="">{full ? (full.word ?? "–") : "…"}</dd>
        </div>
      </dl>
    </div>
  );
}

export function YearRing({ figures, reader }: { figures: Figures; reader: () => Promise<Reader> }) {
  const [cut, setCut] = useState(figures.parts?.[1].first ?? figures.first + 1);
  const [parts, setParts] = useState<{ cut: number; parts?: [Part, Part] }>({ cut, parts: figures.parts });
  // The measuring of whole messages waits for the hand, and never piles up.
  const asked = useRef({ cut, busy: false });
  useEffect(() => {
    asked.current.cut = cut;
    if (asked.current.busy || cut === parts.cut) return;
    let active = true;
    const work = async () => {
      asked.current.busy = true;
      try {
        const desk = await reader();
        for (let at = -1; active && at !== asked.current.cut; ) {
          at = asked.current.cut;
          const measured = await desk.ask("compare", { sides: cutAt(figures, at) });
          if (active) setParts({ cut: at, parts: measured });
        }
      } catch {
        // The counts of the days stand anyway.
      } finally {
        asked.current.busy = false;
      }
    };
    void work();
    return () => {
      active = asked.current.busy;
    };
  }, [cut, parts.cut, reader, figures]);

  const [one, two] = useMemo(() => [countDays(figures, figures.first, cut - 1), countDays(figures, cut, figures.last)], [figures, cut]);
  const full = parts.cut === cut ? parts.parts : undefined;
  return (
    <section className="year">
      <div className="year-words">
        <h2>Cut the year in two</h2>
        <p>Drag the cut around the ring. Both parts are measured on the spot, so a move, a new job or a holiday can be seen in how a group talks.</p>
      </div>
      <Side part={one} full={full?.[0]} side="first" />
      <div className="ring-box">
        <DayRing figures={figures} cut={cut} onCut={setCut} />
        <p className="ring-change">
          <strong data-user-content="">{say.change(one.perDay ? two.perDay / one.perDay - 1 : 0)}</strong>
          <span>messages per day after the cut</span>
        </p>
      </div>
      <Side part={two} full={full?.[1]} side="second" />
      <a className="key year-open" href={`/editor/?poster=versus&cut=${new Date(cut * 86_400_000).toISOString().slice(0, 10)}`}>
        Put this comparison on a poster
      </a>
    </section>
  );
}
