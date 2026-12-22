"use client";
import { BookOpenText, Scissors, UserPen } from "lucide-react";
import { type CSSProperties, Fragment, useState } from "react";
import type { Contents } from "@/engine/protocol";
import { DAY } from "@/engine/clock";
import { plural, t } from "@/i18n";
import { paint } from "@/posters/palette";
import * as say from "@/posters/say";
import type { Figures, Look, TrackId } from "@/posters/scenes";
import { type Row, tracks } from "@/posters/tracks";
import { colourOf } from "@/deck/shown";
import type { Colours } from "./arrangement";
import { type Compare, lastYears } from "./period";

const aboutPeople: readonly TrackId[] = ["first", "starter", "share", "night", "silence", "emoji", "media"];

/** The rows below each heading. */
function groupsOf(rows: Row[]): Row[][] {
  const heads = rows.flatMap(({ group }, index) => (group || !index ? [index] : []));
  return heads.map((from, index) => rows.slice(from, heads[index + 1]));
}

type Props = {
  figures: Figures;
  contents: Contents;
  look: Look;
  track?: TrackId;
  day: number;
  colours: Colours;
  compare: Compare;
  setCompare: (compare: Compare) => void;
  read: () => void;
  cutHere: (day: number) => void;
  nameThem: () => void;
};

/** What stands behind a poster: what was counted, and all the numbers. */
export function FiguresPanel({ figures, contents, look, track, day, colours, compare, setCompare, read, cutHere, nameThem }: Props) {
  if (!track) {
    const count = figures.perDay[day - figures.first] ?? 0;
    return (
      <section className="figures" aria-label={t("Figures")}>
        <h2>{count ? t("An ordinary day") : t("A quiet day")}</h2>
        <p>{count ? plural(count, "{number} message was written on {date}.", "{number} messages were written on {date}.", { number: say.number(count), date: say.date(day, true) }) : t("Nobody wrote anything on {date}.", { date: say.date(day, true) })}</p>
        <div className="figures-keys">
          <button type="button" className="key slim" onClick={read} disabled={!count}>
            <BookOpenText size={18} aria-hidden="true" />
            Read this day
          </button>
          <button type="button" className="key slim" onClick={() => cutHere(day)} disabled={day <= figures.first} title={day <= figures.first ? t("Nothing was written before the first day.") : undefined}>
            <Scissors size={18} aria-hidden="true" />
            Cut the tape here
          </button>
        </div>
      </section>
    );
  }
  const { title, means, rows } = tracks[track];
  const list = rows(figures, look);
  const colour = paint[colourOf(track, colours)];
  return (
    <section className="figures" aria-label={t("Figures")} style={{ "--bar": colour === paint.white || colour === paint.navy ? paint.sky : colour } as CSSProperties}>
      <h2>{title(figures)}</h2>
      <p>{means(figures)}</p>
      {track === "versus" ? <Comparison figures={figures} contents={contents} look={look} compare={compare} setCompare={setCompare} day={day} cutHere={cutHere} /> : null}
      {track === "versus"
        ? null
        : groupsOf(list).map((group) => (
            <Fragment key={group[0].group ?? ""}>
              {group[0].group ? <h3>{group[0].group}</h3> : null}
              <dl className="figures-list" data-user-content="">
                {group.map(({ name, value, share }) => (
                  <div key={`${name} ${value}`} style={share === undefined ? undefined : ({ "--share": `${share && Math.max(1.5, share * 100).toFixed(1)}%` } as CSSProperties)} data-bar={share === undefined ? undefined : ""}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </Fragment>
          ))}
      <div className="figures-keys">
        <button type="button" className="key slim" onClick={read}>
          <BookOpenText size={18} aria-hidden="true" />
          Read what was written
        </button>
        {aboutPeople.includes(track) && !look.names ? (
          <button type="button" className="key slim" onClick={nameThem}>
            <UserPen size={18} aria-hidden="true" />
            Write nicknames
          </button>
        ) : null}
      </div>
    </section>
  );
}

const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** The day of the cut. Typed digit by digit it passes days outside of the chat: they stand until the field is left, and cut nothing. */
function DayField({ day, first, last, change }: { day: number; first: number; last: number; change: (day: number) => void }) {
  const [typed, setTyped] = useState<string>();
  return (
    <input
      type="date"
      value={typed ?? isoDay(day)}
      min={isoDay(first)}
      max={isoDay(last)}
      onChange={(event) => {
        setTyped(event.target.value);
        const next = Math.floor(event.target.valueAsNumber / DAY);
        if (next >= first && next <= last) change(next);
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}

/** Two halves, two years, or before and after a day. */
function Comparison({ figures, contents, look, compare, setCompare }: Pick<Props, "figures" | "contents" | "look" | "compare" | "setCompare" | "day" | "cutHere">) {
  const years = lastYears(contents);
  const parts = figures.parts;
  const cut = compare.kind === "cut" ? compare.day : (parts?.[1].first ?? figures.first + 1);
  const pairs: [string, (index: 0 | 1) => string][] = parts
    ? [
        [t("Messages"), (index) => say.number(parts[index].total)],
        [t("A day"), (index) => say.number(parts[index].perDay, 1)],
        [t("Silent days"), (index) => say.number(parts[index].silent)],
        [t("Longest silence"), (index) => say.length(parts[index].longest / 1000)],
        [t("Loudest at"), (index) => say.hour(parts[index].hour)],
        [t("Answers after"), (index) => (parts[index].reply < 0 ? t("too few answers") : say.length(parts[index].reply))],
        [t("After midnight"), (index) => say.number(parts[index].nights)],
        [t("Emoji"), (index) => parts[index].emoji ?? "–"],
        ...(look.words ? [[t("Word"), (index: 0 | 1) => parts[index].word ?? "–"] as [string, (index: 0 | 1) => string]] : []),
      ]
    : [];
  return (
    <>
      <div className="compare">
        <label>
          <span>Compare</span>
          <select
            value={compare.kind}
            onChange={(event) => {
              const kind = event.target.value;
              if (kind === "years" && years) setCompare({ kind, ...years });
              else if (kind === "cut") setCompare({ kind, day: cut });
              else setCompare({ kind: "halves" });
            }}
          >
            <option value="halves">{t("Two halves")}</option>
            <option value="cut">{t("Before and after a day")}</option>
            {years ? <option value="years">{t("Two years")}</option> : null}
          </select>
        </label>
        {compare.kind === "cut" ? (
          <label>
            <span>The second part begins on</span>
            <DayField day={compare.day} first={figures.first + 1} last={figures.last} change={(day) => setCompare({ kind: "cut", day })} />
          </label>
        ) : null}
        {compare.kind === "years"
          ? (["first", "second"] as const).map((side) => (
              <label key={side}>
                <span>{side === "first" ? t("The first year") : t("The second year")}</span>
                <select value={compare[side]} onChange={(event) => setCompare({ ...compare, [side]: Number(event.target.value) })}>
                  {contents.years.map(([year]) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            ))
          : null}
      </div>
      {parts ? (
        <table className="compare-table" data-user-content="">
          <thead>
            <tr>
              <td />
              <th scope="col">{look.dates ? say.stretch(parts[0], say.yearOf(parts[0].first) !== say.yearOf(parts[1].last)) : t("The first part")}</th>
              <th scope="col">{look.dates ? say.stretch(parts[1], say.yearOf(parts[0].first) !== say.yearOf(parts[1].last)) : t("The second part")}</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value(0)}</td>
                <td>{value(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}
