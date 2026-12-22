"use client";
import { useEffect, useRef, useState } from "react";
import type { Winder } from "./winder";

const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/** How far each wheel has turned for this day. The last one rolls, the others follow when it passes nine. */
export function wheels(value: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => {
    const unit = 10 ** (count - 1 - index);
    const whole = Math.floor(value / unit) % 10;
    if (unit === 1) return whole + (value % 1);
    // It starts to turn during the last step of the wheel beside it.
    return whole + Math.max(0, (value % unit) - (unit - 1));
  });
}

/** The mechanical counter: the day of the tape, starting with 001. */
export function Counter({ winder }: { winder: Winder }) {
  const root = useRef<HTMLDivElement>(null);
  const count = Math.max(3, String(winder.length).length);
  const [start] = useState(winder.position);
  useEffect(() => {
    const show = (position: number) => {
      const reels = root.current?.querySelectorAll<HTMLElement>("i") ?? [];
      // At rest the digits stand straight.
      const value = winder.mode === "still" ? Math.floor(position) + 1 : position + 0.5;
      wheels(value, reels.length).forEach((turn, index) => {
        reels[index].style.transform = `translateY(${(-turn * 1.3).toFixed(3)}em)`;
      });
    };
    show(winder.position);
    return winder.watch(show);
  }, [winder]);
  return (
    <div className="counter" ref={root} aria-hidden="true">
      {wheels(Math.floor(start) + 1, count).map((turn, index) => (
        <span key={`${count}-${index}`}>
          <i style={{ transform: `translateY(${(-turn * 1.3).toFixed(3)}em)` }}>
            {digits.map((digit, place) => (
              <b key={place}>{digit}</b>
            ))}
          </i>
        </span>
      ))}
    </div>
  );
}
