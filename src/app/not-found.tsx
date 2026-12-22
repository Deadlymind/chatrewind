import { Reel } from "@/deck/Reel";
import "@/deck/deck.css";
import "./text.css";

export const metadata = {
  title: { absolute: "Page not found · ChatRewind" },
  robots: { index: false },
};
export default function NotFound() {
  return (
    <section className="lost">
      <h1>This part of the tape is blank</h1>
      <p>There is no page at this address. It may have moved, or a letter got lost on the way.</p>
      <p className="text-next">
        <a className="key main large" href="/editor/">
          Rewind a chat
        </a>
        <a className="key large" href="/">
          Home
        </a>
      </p>
      <div className="window blank" aria-hidden="true">
        <Reel side="left" part={0.5} rings={[]} />
        <Reel side="right" part={0.5} rings={[]} />
        <span className="playhead" />
      </div>
    </section>
  );
}
