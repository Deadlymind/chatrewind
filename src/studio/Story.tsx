"use client";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { sideways, useFinger } from "@/deck/finger";
import type { Shown } from "@/deck/Stage";
import { t } from "@/i18n";
import { paint } from "@/posters/palette";
import { Poster } from "@/posters/Poster";

/** Seconds that a poster stays. */
const stay = 6;

/** All posters one after the other, with nothing else on the screen. */
export function Story({ posters, start, close }: { posters: readonly Shown[]; start: number; close: (last: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useFinger(dialog, sideways);
  /** Where a finger or the mouse was put down on the poster. On a key it is nowhere. */
  const down = useRef<number | undefined>(undefined);
  const bar = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState(start);
  // For people who asked for less motion nothing runs by itself.
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const spent = useRef(0);
  const last = posters.length - 1;
  const poster = posters[Math.min(at, last)];

  useEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
    // Space plays and pauses from the start.
    player.current?.focus();
    // Whoever leaves the full screen of the browser is done with the story as well.
    const left = () => {
      if (!document.fullscreenElement) element?.close();
    };
    document.addEventListener("fullscreenchange", left);
    return () => {
      document.removeEventListener("fullscreenchange", left);
      element?.close();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const go = useCallback(
    (to: number) => {
      spent.current = 0;
      setAt(Math.min(last, Math.max(0, to)));
    },
    [last],
  );

  useEffect(() => {
    const segment = bar.current?.children[at] as HTMLElement | undefined;
    segment?.style.setProperty("--done", String(spent.current / stay));
    if (!playing) return;
    let before = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      spent.current += Math.min(0.2, (now - before) / 1000);
      before = now;
      segment?.style.setProperty("--done", String(Math.min(1, spent.current / stay)));
      if (spent.current < stay) frame = requestAnimationFrame(tick);
      else if (at < last) go(at + 1);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [at, playing, last, go]);

  const toggle = () => {
    // At the end it starts again.
    if (!playing && at === last && spent.current >= stay) go(0);
    setPlaying(!playing);
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are listened to in onKeyDown
    <dialog
      ref={dialog}
      className="story"
      aria-label={t("Posters in full screen")}
      style={{ background: poster.scene.ground }}
      data-light={[paint.tomato, paint.navy].some((dark) => dark === poster.scene.ground) ? undefined : ""}
      onClose={() => close(at)}
      onPointerDown={(event) => {
        down.current = event.target instanceof Element && event.target.closest("button") ? undefined : event.clientX;
      }}
      onPointerUp={(event) => {
        if (down.current === undefined) return;
        const way = event.clientX - down.current;
        if (Math.abs(way) < 10) return;
        // That was no tap. A click that follows is not meant either.
        down.current = undefined;
        if (Math.abs(way) > 40) go(at + (way < 0 ? 1 : -1));
      }}
      onClick={(event) => {
        // A tap on the left third goes back, a tap anywhere else goes on.
        if (down.current === undefined || (event.target instanceof Element && event.target.closest("button"))) return;
        down.current = undefined;
        go(at + (event.clientX < window.innerWidth / 3 ? -1 : 1));
      }}
      onKeyDown={(event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1, Home: -posters.length, End: posters.length }[event.key];
        if (step) {
          event.preventDefault();
          go(at + step);
        } else if (event.key === " " && !(event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          toggle();
        }
      }}
    >
      <div className="story-bar" ref={bar} aria-hidden="true">
        {posters.map(({ track }, index) => (
          <span key={track} data-past={index < at || undefined} data-now={index === at || undefined} />
        ))}
      </div>
      <div className="story-poster">
        <Poster scene={poster.scene} label={`${poster.title}: ${poster.says}`} />
      </div>
      {/* Not switched off at the ends, or the focus would be lost and the arrow keys with it. */}
      <button type="button" className="story-side before" aria-label={t("Previous poster")} aria-disabled={at === 0} onClick={() => go(at - 1)}>
        <ChevronLeft size={34} aria-hidden="true" />
      </button>
      <button type="button" className="story-side after" aria-label={t("Next poster")} aria-disabled={at === last} onClick={() => go(at + 1)}>
        <ChevronRight size={34} aria-hidden="true" />
      </button>
      <div className="story-keys">
        <button ref={player} type="button" aria-label={playing ? t("Pause") : t("Play")} onClick={toggle}>
          {playing ? <Pause size={22} fill="currentColor" aria-hidden="true" /> : <Play size={22} fill="currentColor" aria-hidden="true" />}
        </button>
        <span className="story-count" data-user-content="">
          {t("{number} of {total}", { number: at + 1, total: posters.length })}
        </span>
        <button type="button" aria-label={t("Close")} onClick={() => dialog.current?.close()}>
          <X size={24} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
