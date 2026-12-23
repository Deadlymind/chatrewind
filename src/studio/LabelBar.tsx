"use client";
import { FolderOpen, Redo2, SlidersHorizontal, Undo2 } from "lucide-react";
import type { Contents } from "@/engine/protocol";
import type { DayOrder, Order, Source } from "@/engine/types";
import { plural, t } from "@/i18n";
import * as say from "@/posters/say";
import type { Figures } from "@/posters/scenes";
import { shownTitle } from "./covering";
import { Menu } from "./Menu";
import { isLong, type Period } from "./period";
import { Switch } from "./Switch";

export type Seen = { names: boolean; words: boolean; dates: boolean };
const orderName = (order: DayOrder): string => ({ dmy: t("Day first"), mdy: t("Month first"), ymd: t("Year first") })[order];
const orders = ["auto", "dmy", "mdy", "ymd"] as const satisfies readonly Order[];
const sourceName = (source: Source): string => ({ whatsapp: "WhatsApp", telegram: "Telegram", meta: t("Messenger or Instagram"), line: "LINE", kakao: "KakaoTalk", signal: "Signal", text: t("Text file"), table: t("Table") })[source];

type Props = {
  contents: Contents;
  figures: Figures;
  sample: boolean;
  period: Period;
  choosePeriod: (period: Period) => void;
  seen: Seen;
  see: (seen: Seen) => void;
  order: Order;
  chooseOrder: (order: Order) => void;
  askColumns?: () => void;
  keep: boolean;
  setKeep: (keep: boolean) => void;
  pick: () => void;
  eject: () => void;
  history: History;
};
type History = { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };

/**
 * Back and forward again. On a phone they stand beside the poster, where there is room for them.
 * With nothing left to undo a key stays where it is, or the keyboard would lose its place.
 */
export function HistoryKeys({ history, className }: { history: History; className: string }) {
  return (
    <>
      <button type="button" className={`key square undo ${className}`} aria-label={t("Undo")} aria-disabled={!history.canUndo} title={history.canUndo ? undefined : t("There is nothing to undo.")} onClick={history.undo}>
        <Undo2 size={20} aria-hidden="true" />
      </button>
      <button type="button" className={`key square redo ${className}`} aria-label={t("Redo")} aria-disabled={!history.canRedo} title={history.canRedo ? undefined : t("There is nothing to redo.")} onClick={history.redo}>
        <Redo2 size={20} aria-hidden="true" />
      </button>
    </>
  );
}

/** The label of the cassette: what is on it, what of it may be seen, and how it was read. */
export function LabelBar({ contents, figures, sample, period, choosePeriod, seen, see, order, chooseOrder, askColumns, keep, setKeep, pick, eject, history }: Props) {
  const long = isLong(contents);
  const title = shownTitle(contents, seen.names);
  const facts = [
    plural(figures.total, "{number} message", "{number} messages", { number: say.number(figures.total) }),
    plural(figures.people.length, "{number} person", "{number} people", { number: say.number(figures.people.length) }),
    say.shortStretch(figures),
  ];
  return (
    <header className="label" data-sample={sample || undefined}>
      <div className="label-name">
        <h1 data-user-content="" title={title || undefined}>
          {title || t("Your chat")}
        </h1>
        <ul className="label-facts" data-user-content="">
          {(sample ? [t("A made-up club"), ...facts] : [...facts, sourceName(contents.source)]).map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
      <div className="label-tools">
        {long || contents.years.length > 1 ? (
          <label className="label-period">
            <span className="label-caption">Period</span>
            <select value={String(period)} onChange={(event) => choosePeriod(event.target.value === "all" || event.target.value === "last" ? event.target.value : Number(event.target.value))}>
              <option value="all">{t("The whole chat")}</option>
              {long ? <option value="last">{t("The last 12 months")}</option> : null}
              {[...contents.years].reverse().map(([year]) => (
                <option key={year} value={year} data-user-content="">
                  {year}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <fieldset className="switches" aria-label={t("Show on the posters")}>
          <span className="label-caption" aria-hidden="true">
            {t("Show on the posters")}
          </span>
          <Switch on={seen.names} change={(names) => see({ ...seen, names })}>
            {t("Names")}
          </Switch>
          <Switch on={seen.words} change={(words) => see({ ...seen, words })}>
            {t("Words")}
          </Switch>
          <Switch on={seen.dates} change={(dates) => see({ ...seen, dates })}>
            {t("Dates")}
          </Switch>
        </fieldset>
        <div className="label-keys">
          <HistoryKeys history={history} className="not-phone" />
          {sample ? null : (
            <Menu className="key square" name={t("About this chat")} label={<SlidersHorizontal size={20} aria-hidden="true" />}>
              {contents.order ? (
                <fieldset className="menu-part">
                  <legend>Dates in this file</legend>
                  {orders.map((value) => (
                    <label key={value} className="menu-choice">
                      <input type="radio" name="order" value={value} checked={order === value} onChange={() => chooseOrder(value)} />
                      <span>{value !== "auto" ? orderName(value) : contents.order ? `${t("Automatic")} (${orderName(contents.order)})` : t("Automatic")}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {askColumns ? (
                <button type="button" className="menu-item" onClick={askColumns}>
                  Choose the columns
                </button>
              ) : null}
              <label className="menu-choice menu-part">
                <input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} />
                <span>
                  <strong>Keep this chat on this device</strong>
                  <small>It stays in the storage of this browser until you take it out or keep another one. Without this it is forgotten when you close the tab.</small>
                </span>
              </label>
              <button type="button" className="menu-item" onClick={eject}>
                Take the chat out
              </button>
            </Menu>
          )}
          <button type="button" className="key label-open" onClick={pick}>
            <FolderOpen size={20} aria-hidden="true" />
            <span>Open a chat</span>
          </button>
        </div>
      </div>
    </header>
  );
}
