"use client";
import { ChevronDown, ChevronUp, GripVertical, Shuffle } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { t } from "@/i18n";
import { paint } from "@/posters/palette";
import type { Figures, Look, TrackId } from "@/posters/scenes";
import { tracks } from "@/posters/tracks";
import { from, useFinger } from "@/deck/finger";
import { colourOf } from "@/deck/shown";
import { type Colours, move } from "./arrangement";

const onTheGrip = from(".order-grip");

type Props = {
  figures: Figures;
  look: Look;
  order: readonly TrackId[];
  /** True once somebody has changed it. */
  arranged: boolean;
  off: readonly TrackId[];
  colours: Colours;
  current?: TrackId;
  go: (track: TrackId) => void;
  reorder: (order: TrackId[] | undefined) => void;
  include: (track: TrackId, on: boolean) => void;
  mix: () => void;
};

/** The inlay card of the cassette: what is on it, in which order, and what was left out. */
export function RunningOrder({ figures, look, order, arranged, off, colours, current, go, reorder, include, mix }: Props) {
  const list = useRef<HTMLOListElement>(null);
  useFinger(list, onTheGrip);
  const [drag, setDrag] = useState<{ id: TrackId; to: number }>();
  const shown = drag ? move(order, drag.id, drag.to) : order;
  /** Says where a poster has gone, for people who hear the page. */
  const [placed, setPlaced] = useState("");

  const grab = (event: PointerEvent<HTMLButtonElement>, id: TrackId) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id, to: order.indexOf(id) });
  };
  const pull = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || !list.current) return;
    const rows = [...list.current.children].map((row) => row.getBoundingClientRect());
    const under = rows.findIndex((box) => event.clientY < box.top + box.height / 2);
    // Rows above the dragged one keep their place, the ones below have moved up by one.
    const here = shown.indexOf(drag.id);
    const to = under < 0 ? rows.length - 1 : under > here ? under - 1 : under;
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const drop = () => {
    if (drag && drag.to !== order.indexOf(drag.id)) reorder(move(order, drag.id, drag.to));
    setDrag(undefined);
  };
  const step = (id: TrackId, by: 1 | -1) => {
    const to = order.indexOf(id) + by;
    if (to < 0 || to >= order.length) return;
    reorder(move(order, id, to));
    setPlaced(t("“{title}” is now number {number} of {total}", { title: tracks[id].title(figures), number: to + 1, total: order.length }));
  };
  const press = (event: KeyboardEvent, id: TrackId) => {
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : undefined;
    if (!by) return;
    event.preventDefault();
    step(id, by);
  };

  return (
    <section className="order" aria-label={t("Posters")}>
      <ol ref={list}>
        {shown.map((id) => {
          const track = tracks[id];
          const missing = track.missing?.(figures, look);
          const on = !missing && !off.includes(id);
          const title = track.title(figures);
          return (
            <li key={id} data-track={id} data-off={!on || undefined} data-drag={drag?.id === id || undefined} aria-current={current === id || undefined}>
              <input type="checkbox" className="order-on" checked={on} disabled={Boolean(missing)} aria-label={t("Put “{title}” on the tape", { title })} onChange={(event) => include(id, event.target.checked)} />
              <button type="button" className="order-go" disabled={Boolean(missing)} onClick={() => go(id)}>
                <span className="order-colour" style={{ background: paint[colourOf(id, colours)] }} aria-hidden="true" />
                <span className="order-title">{title}</span>
                {missing ? null : <span className="order-figure">{track.brief(figures, look)}</span>}
                {missing ? <small>{missing}</small> : null}
              </button>
              {current === id && on ? (
                <span className="order-steps">
                  <button type="button" aria-label={t("Move “{title}” up", { title })} aria-disabled={shown[0] === id} onClick={() => step(id, -1)}>
                    <ChevronUp size={18} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={t("Move “{title}” down", { title })} aria-disabled={shown[shown.length - 1] === id} onClick={() => step(id, 1)}>
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                </span>
              ) : null}
              <button type="button" className="order-grip" aria-label={t("Move “{title}”: drag it or use the arrow keys", { title })} onPointerDown={(event) => grab(event, id)} onPointerMove={pull} onPointerUp={drop} onPointerCancel={() => setDrag(undefined)} onKeyDown={(event) => press(event, id)}>
                <GripVertical size={18} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="order-foot">
        <button type="button" className="key slim" onClick={mix}>
          <Shuffle size={18} aria-hidden="true" />
          Mix the colours
        </button>
        <button type="button" className="key slim" aria-disabled={!arranged} title={arranged ? undefined : t("The posters are in the order of the tape.")} onClick={() => arranged && reorder(undefined)}>
          Tape order
        </button>
      </div>
      <p className="hidden-text" role="status" data-user-content="">
        {placed}
      </p>
    </section>
  );
}
