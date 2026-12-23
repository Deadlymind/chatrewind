"use client";
import { useMemo } from "react";
import { Sources } from "@/home/Shelf";
import { rtl } from "@/i18n";
import { Poster } from "@/posters/Poster";
import { draw, type Look, trackIds } from "@/posters/scenes";
import { tracks } from "@/posters/tracks";
import { useLetters } from "@/posters/useLetters";
import type { Sample } from "@/sample-days";
import { useSample } from "@/sample-hook";

/** The inlay of the cassette: every poster with what it counts and what it found in the sample. */
export function Guide({ english }: { english: Sample }) {
  const {
    sample: { figures },
  } = useSample(english);
  const letters = useLetters();
  const right = rtl();
  const notes = useMemo(() => {
    const look: Look = { format: "portrait", names: true, words: true, dates: true, nicknames: {}, signed: false, rtl: right };
    return trackIds
      .filter((id) => !tracks[id].missing?.(figures, look))
      .map((id) => ({ id, title: tracks[id].title(figures), means: tracks[id].means(figures), says: tracks[id].says(figures, look), scene: draw(id, figures, look, tracks[id].colour) }));
    // biome-ignore lint/correctness/useExhaustiveDependencies: another language or a late font changes the lines on the posters
  }, [figures, right, letters]);
  return (
    <article className="text-page">
      <header className="text-head">
        <h1>What each poster counts</h1>
        <p>Every figure is counted from the messages in your file, on your device. This is what each one means, with the hiking club from the front page as the example.</p>
      </header>
      <ul className="notes">
        {notes.map(({ id, title, means, says, scene }) => (
          <li key={id} id={id}>
            <Poster scene={scene} label={title} />
            <div>
              <h2>{title}</h2>
              <p>{means}</p>
              <p className="notes-says" data-user-content="">
                {says}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <section className="text-section reading">
        <h2>How a file is read</h2>
        <dl className="facts">
          <div>
            <dt>Day or month first</dt>
            <dd>1/2/25 can be the first of February or the second of January. The order that does not jump back in time is taken. You can choose another one, and the file is read again.</dd>
          </div>
          <div>
            <dt>Lines that are not messages</dt>
            <dd>“Ada joined”, “Messages are encrypted” and other notices of the app are recognised and left out of every figure.</dd>
          </div>
          <div>
            <dt>Conversations</dt>
            <dd>After eight hours of silence the next message begins a new conversation. Whoever writes it has started the talk, and the first other person has answered.</dd>
          </div>
          <div>
            <dt>Times</dt>
            <dd>Times are taken as your phone wrote them. Nothing is moved to another time zone. When summer time ends, the clock shows one hour of the night twice, and the messages of these two hours stand mixed.</dd>
          </div>
          <div>
            <dt>Words</dt>
            <dd>A word goes on to the next space or hyphen. A number or a time such as 10:30 is one word, a link or a mail address is none. Chinese, Japanese and Thai are written without spaces: there the browser says where a word ends.</dd>
          </div>
          <div>
            <dt>Several files</dt>
            <dd>Open two exports of the same chat together and they are joined. What is in both counts once, also when one comes from an iPhone and the other from an Android phone. People need the same names in both files, and both phones the same time of day.</dd>
          </div>
        </dl>
      </section>
      <section className="text-section getting" id="sources">
        <div>
          <h2>Getting a chat out of its app</h2>
          <a className="key main large" href="/editor/">
            Rewind a chat
          </a>
        </div>
        <Sources open="WhatsApp" />
      </section>
    </article>
  );
}
