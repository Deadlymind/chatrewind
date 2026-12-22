"use client";
import { type RefObject, useEffect } from "react";

/** Whether a finger belongs to an element, asked with its first step. */
type Mine = (x: number, y: number, target: EventTarget | null) => boolean;
export const sideways: Mine = (x, y) => Math.abs(x) >= Math.abs(y);
export const from =
  (grip: string): Mine =>
  (_x, _y, target) =>
    target instanceof Element && target.closest(grip) !== null;

/**
 * Tells the browser with the first step of a finger that nothing is going to scroll. Otherwise it takes a
 * quick swipe for a page that is running out, and the next tap only stops that and presses nothing.
 */
export function useFinger(box: RefObject<HTMLElement | null>, mine: Mine): void {
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let start: { x: number; y: number } | undefined;
    let ours: boolean | undefined;
    const down = ({ touches }: TouchEvent) => {
      // Two fingers enlarge the page.
      start = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : undefined;
      ours = undefined;
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      const [finger] = event.touches;
      ours ??= mine(finger.clientX - start.x, finger.clientY - start.y, event.target);
      if (ours && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchstart", down, { passive: true });
    element.addEventListener("touchmove", move, { passive: false });
    return () => {
      element.removeEventListener("touchstart", down);
      element.removeEventListener("touchmove", move);
    };
  }, [box, mine]);
}
