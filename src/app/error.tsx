"use client";
import "./text.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="lost">
      <h1>The tape got stuck</h1>
      <p>Something went wrong while this page was drawn. Your file was not changed. Try again, or open a smaller part of the chat.</p>
      <p className="text-next">
        <button className="key main large" type="button" onClick={reset}>
          Try again
        </button>
        <a className="key large" href="/">
          Home
        </a>
      </p>
    </section>
  );
}
