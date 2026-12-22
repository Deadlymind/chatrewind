"use client";
import { FastForward, Pause, Play, Rewind } from "lucide-react";
import { t } from "@/i18n";
import { useDay, useMode } from "./useWinder";
import type { Winder } from "./winder";

/** Back, play and forward, as on every tape deck. */
export function Transport({ winder }: { winder: Winder }) {
  const playing = useMode(winder) === "play";
  useDay(winder);
  const [before, after] = [winder.beside(-1), winder.beside(1)];
  return (
    <div className="transport" role="group" aria-label={t("Tape")}>
      <button type="button" className="key" aria-label={t("Previous good part")} disabled={before === undefined} onClick={() => before !== undefined && winder.wind(before)}>
        <Rewind size={22} fill="currentColor" aria-hidden="true" />
      </button>
      <button type="button" className="key play" aria-label={playing ? t("Stop the tape") : t("Play the tape")} aria-pressed={playing} onClick={() => (playing ? winder.stop() : winder.play())}>
        {playing ? <Pause size={22} fill="currentColor" aria-hidden="true" /> : <Play size={22} fill="currentColor" aria-hidden="true" />}
      </button>
      <button type="button" className="key" aria-label={t("Next good part")} disabled={after === undefined} onClick={() => after !== undefined && winder.wind(after)}>
        <FastForward size={22} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  );
}
