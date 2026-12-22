"use client";
import { FolderOpen } from "lucide-react";
import { inkOn, paint } from "@/posters/palette";
import { sources } from "./sources";
import "./shelf.css";

/** Cassettes on a shelf. Each spine opens and shows how to get a chat out of that app. */
export function Sources({ open }: { open?: string }) {
  return (
    <div className="spines">
      {sources.map(({ name, files, colour, steps, note }) => (
        <details key={name} name="source" className="spine" open={name === open}>
          <summary style={{ background: colour === "tomato" ? "var(--press)" : colour === "navy" ? "var(--night)" : paint[colour], color: inkOn(paint[colour]) }}>
            <span className="spine-name">{name}</span>
            <span className="spine-files" translate="no">
              {files}
            </span>
          </summary>
          <div className="spine-inlay">
            <ol>
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {note ? <p>{note}</p> : null}
          </div>
        </details>
      ))}
    </div>
  );
}

export function Shelf({ pick }: { pick: () => void }) {
  return (
    <section className="shelf">
      <div className="shelf-words">
        <h2>Where the tapes come from</h2>
        <p>Messengers can write a chat into a file. It takes a minute, and photos can stay at home: only the text is needed.</p>
        <button type="button" className="key main large" onClick={pick}>
          <FolderOpen size={21} aria-hidden="true" />
          Open your chat
        </button>
      </div>
      <Sources open="WhatsApp" />
    </section>
  );
}
