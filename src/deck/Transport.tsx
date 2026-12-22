"use client";
import { FastForward, Pause, Play, Rewind } from "lucide-react";
import { t } from "@/i18n";
import { useMode } from "./useWinder";
import type { Winder } from "./winder";

/** Back, play and forward, as on every tape deck. */
export function Transport({ winder }: { winder: Winder }) {
  const playing = useMode(winder) === "play";
  // Behind the last good part comes the first one again: the whole tape runs back.
  const go = (way: 1 | -1) => {
    const next = winder.beside(way) ?? (way > 0 ? winder.stops[0] : winder.stops[winder.stops.length - 1]);
    if (next !== undefined) winder.wind(next);
  };
  return (
    <fieldset className="transport" aria-label={t("Tape")}>
      <button type="button" className="key" aria-label={t("Previous good part")} onClick={() => go(-1)}>
        <Rewind size={22} fill="currentColor" aria-hidden="true" />
      </button>
      <button type="button" className="key play" aria-label={playing ? t("Stop the tape") : t("Play the tape")} data-down={playing || undefined} onClick={() => (playing ? winder.stop() : winder.play())}>
        {playing ? <Pause size={22} fill="currentColor" aria-hidden="true" /> : <Play size={22} fill="currentColor" aria-hidden="true" />}
      </button>
      <button type="button" className="key" aria-label={t("Next good part")} onClick={() => go(1)}>
        <FastForward size={22} fill="currentColor" aria-hidden="true" />
      </button>
    </fieldset>
  );
}
