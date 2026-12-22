"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Winder } from "./winder";

/** One tape for the life of a component. */
export function useWinder(length: number, stops: readonly number[], start: number, grain = 1): Winder {
  const [winder] = useState(() => new Winder(length, stops, start, grain));
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => {
      winder.calm = query.matches;
    };
    read();
    query.addEventListener("change", read);
    return () => {
      query.removeEventListener("change", read);
      winder.end();
    };
  }, [winder]);
  return winder;
}

/** Renders again only when the whole day under the playhead changes. */
export function useDay(winder: Winder): number {
  return useSyncExternalStore(
    (fn) => winder.watch(fn),
    () => Math.floor(winder.position),
    () => Math.floor(winder.position),
  );
}

/** Whether the tape stands, is held, or runs. */
export function useMode(winder: Winder): Winder["mode"] {
  return useSyncExternalStore(
    winder.listen,
    () => winder.mode,
    () => winder.mode,
  );
}

/** What the words beside the tape are about: see `focus` in winder.ts. */
export function useFocus(winder: Winder): number {
  return useSyncExternalStore(
    (fn) => winder.watch(fn),
    () => winder.focus,
    () => winder.focus,
  );
}

/** The good part under the playhead, if there is one. */
export function useStop(winder: Winder, reach = 1.2): number | undefined {
  return useSyncExternalStore(
    (fn) => winder.watch(fn),
    () => winder.near(winder.position, reach),
    () => winder.near(winder.position, reach),
  );
}
