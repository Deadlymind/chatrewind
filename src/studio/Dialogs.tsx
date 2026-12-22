"use client";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { ColumnRole, Columns } from "@/engine/types";
import type { Choice } from "@/engine/telegram";
import { plural, t } from "@/i18n";
import * as say from "@/posters/say";
import type { Figures } from "@/posters/scenes";

/** A question that has to be answered or put away. */
function Card({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // It is closed while it is still on the page: only then the browser gives the focus back to the key that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
    return () => element?.close();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog without any help
    <dialog ref={dialog} className="card" aria-label={title} onCancel={(event) => event.target === event.currentTarget && close()} onClick={(event) => event.target === event.currentTarget && close()}>
      <div className="card-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

const roles: [ColumnRole, () => string][] = [
  ["date", () => t("Date, or date and time")],
  ["time", () => t("Time")],
  ["name", () => t("Name")],
  ["text", () => t("Message")],
  ["none", () => t("Leave out")],
];

/** Shows the first rows of a table and asks what stands in its columns. */
export function ColumnsDialog({ columns, use, close }: { columns: Columns; use: (roles: ColumnRole[]) => void; close: () => void }) {
  const [chosen, setChosen] = useState(columns.roles);
  // Every role but "leave out" belongs to one column only: the one before gives it up.
  const give = (index: number, role: ColumnRole) => setChosen(chosen.map((one, at) => (at === index ? role : one === role && role !== "none" ? "none" : one)));
  const ready = chosen.includes("date");
  return (
    <Card title={t("Which column is which?")} close={close}>
      <p>The date is needed. Without a name everything counts for one person, and without a message there are no words.</p>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region has to be reachable with the keyboard */}
      <section className="columns" tabIndex={0} aria-label={t("The first rows of the table")}>
        <table>
          <thead>
            <tr>
              {chosen.map((role, index) => (
                <th key={`${index + 1}`} scope="col">
                  <label>
                    <span data-user-content="">{columns.header[index] || t("Column {number}", { number: index + 1 })}</span>
                    <select value={role} onChange={(event) => give(index, event.target.value as ColumnRole)}>
                      {roles.map(([value, name]) => (
                        <option key={value} value={value}>
                          {name()}
                        </option>
                      ))}
                    </select>
                  </label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody data-user-content="">
            {columns.sample.map((row, index) => (
              <tr key={`${index + 1}`}>
                {chosen.map((role, at) => (
                  <td key={`${at + 1}`} data-out={role === "none" || undefined}>
                    {row[at]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="card-keys">
        <button type="button" className="key main" disabled={!ready} onClick={() => use(chosen)}>
          Read the table
        </button>
        <button type="button" className="key" onClick={close}>
          Cancel
        </button>
        {ready ? null : <p role="status">Say in which column the date stands.</p>}
      </div>
    </Card>
  );
}

const mostChats = 200;
/** A file with a whole account in it holds many chats. */
export function ChatsDialog({ choices, choose, close }: { choices: readonly Choice[]; choose: (index: number) => void; close: () => void }) {
  const [query, setQuery] = useState("");
  const list = choices
    .map((choice, index) => ({ ...choice, index }))
    .filter(({ title, count }) => count > 0 && title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.count - a.count);
  const shown = list.slice(0, mostChats);
  return (
    <Card title={t("Which chat?")} close={close}>
      <p>This file holds a whole account. One chat at a time goes on the tape.</p>
      {choices.length > 8 ? <input type="search" className="card-search" aria-label={t("Search for a chat")} placeholder={t("Search for a chat")} value={query} onChange={(event) => setQuery(event.target.value)} /> : null}
      <ul className="chats" data-user-content="">
        {shown.map(({ title, count, index }) => (
          <li key={index}>
            <button type="button" onClick={() => choose(index)}>
              <span>{title || t("Without a name")}</span>
              <small>{plural(count, "{number} message", "{number} messages", { number: say.number(count) })}</small>
            </button>
          </li>
        ))}
      </ul>
      <div className="card-keys">
        <button type="button" className="key" onClick={close}>
          Cancel
        </button>
        <p role="status">{!list.length ? (query ? t("No chat has this name.") : t("Nobody has written anything in these chats.")) : list.length > shown.length ? t("These are the {number} largest chats. Search for the others.", { number: shown.length }) : null}</p>
      </div>
    </Card>
  );
}

/** Names that are written on the tape, over the real ones. */
export function NamesDialog({ figures, nicknames, write, close }: { figures: Figures; nicknames: Readonly<Record<number, string>>; write: (nicknames: Record<number, string>) => void; close: () => void }) {
  return (
    <Card title={t("Nicknames for the posters")} close={close}>
      <p>They stand on the tape as long as the real names are covered. Whoever has none stays a number.</p>
      <ul className="nicknames">
        {figures.people.slice(0, 60).map(({ id, name }) => (
          <li key={id}>
            <label>
              <span data-user-content="">{name}</span>
              <input type="text" maxLength={24} value={nicknames[id] ?? ""} placeholder={t("Member {number}", { number: id + 1 })} onChange={(event) => write({ ...nicknames, [id]: event.target.value })} />
            </label>
          </li>
        ))}
      </ul>
      <div className="card-keys">
        <button type="button" className="key main" onClick={close}>
          Done
        </button>
      </div>
    </Card>
  );
}
