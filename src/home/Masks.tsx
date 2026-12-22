"use client";
import { Eye, EyeOff } from "lucide-react";
import { type CSSProperties, useMemo, useState } from "react";
import { rtl, t } from "@/i18n";
import { Poster } from "@/posters/Poster";
import { draw, type Figures, type Look, readable } from "@/posters/scenes";
import { tracks } from "@/posters/tracks";
import { lostHour } from "@/sample";
import "./masks.css";

/** A strip of tape over something. Lifted, it comes off from its near end. */
function Tape({ off, place, children }: { off: boolean; place: number; children?: string }) {
  return (
    <span className="tape" data-off={off || undefined} style={{ "--i": place, "--turn": `${(place % 3) - 1}deg` } as CSSProperties} aria-hidden={off}>
      {children}
    </span>
  );
}

export function Masks({ figures, letters }: { figures: Figures; letters: string }) {
  const [names, setNames] = useState(false);
  const [words, setWords] = useState(false);
  const right = rtl();
  const people = figures.people;
  // The club is listed in its own order in the sample, the members are numbered by how much they wrote.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the sample is written anew in every language
  const lines = useMemo(() => {
    const order = [t("Maya"), t("Theo"), t("Ines"), t("Sami"), t("Aya"), t("Olaf")];
    return lostHour()
      .slice(0, 8)
      .map(([who, text], index) => ({ name: order[who], member: (people.find((person) => person.name === order[who])?.id ?? who) + 1, text, time: `14:${String(2 + Math.floor(index / 3)).padStart(2, "0")}` }));
  }, [people, letters]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: so are the texts on the posters
  const posters = useMemo(() => {
    const look: Look = { format: "portrait", names, words, dates: true, nicknames: {}, signed: true, rtl: right };
    const covered: Look = { ...look, names: false, words: false };
    return (["share", "words"] as const).map((track) => ({
      track,
      title: tracks[track].title(figures),
      scene: draw(track, figures, look, tracks[track].colour),
      covered: draw(track, figures, covered, tracks[track].colour),
    }));
  }, [figures, names, words, right, letters]);
  const seen = useMemo(
    () =>
      readable(
        posters.map(({ scene }) => scene),
        posters.map(({ covered }) => covered),
        figures,
      ),
    [posters, figures],
  );
  return (
    <section className="masks">
      <div className="masks-words">
        <h2>Names and words stay under tape</h2>
        <p>On your posters people are called Member 1 to Member 6 until you lift the tape. Messages never appear. The only words that can are the words of the month, and only if you uncover them.</p>
      </div>
      <div className="masks-keys">
        <button type="button" className="key" onClick={() => setNames(!names)}>
          {names ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          {names ? t("Cover the names") : t("Uncover the names")}
        </button>
        <button type="button" className="key" onClick={() => setWords(!words)}>
          {words ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          {words ? t("Cover the words") : t("Uncover the words")}
        </button>
        <p className="masks-count" role="status">
          {t("To be read on these two posters: {names} names and {words} words from the chat.", seen)}
        </p>
      </div>
      <figure className="printout" data-user-content="">
        <figcaption>{t("The sample, 13 September")}</figcaption>
        <ol>
          {lines.map(({ name, member, text, time }, index) => (
            <li key={text}>
              <time>{time}</time>
              <span className="printout-name">
                <b aria-hidden={!names}>{name}</b>
                <Tape off={names} place={index}>
                  {t("Member {number}", { number: member })}
                </Tape>
              </span>
              <span className="printout-text">
                <span aria-hidden={!words}>{text}</span>
                <Tape off={words} place={index + 2} />
              </span>
            </li>
          ))}
        </ol>
      </figure>
      {posters.map(({ track, title, scene }) => (
        <Poster key={track} scene={scene} label={title} className="masks-poster" />
      ))}
    </section>
  );
}
