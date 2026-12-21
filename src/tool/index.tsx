"use client";
import { useMemo, useRef, useState } from "react";
import {
  Download,
  Upload,
  Eye,
  EyeOff,
  MessagesSquare,
  Flame,
  Moon,
  Smile,
  CalendarRange,
  Sparkles,
  Sunrise,
  Trash2,
} from "lucide-react";
import {
  fmt,
  hourLabel,
  parse,
  stats,
  sampleText,
  paint,
  day,
  type Order,
  type Person,
} from "./recap";
import { download } from "./files";
import "./tool.css";
const date = (n: number) => new Date(n).toISOString().slice(0, 10);
const palette = ["#bff16c", "#fcad81", "#b8a1ff", "#ff9ecd", "#7ce2d2"];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function analyze(raw: string, sort: Order) {
  try {
    return { data: parse(raw, sort), error: "" };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "Could not read messages.",
    };
  }
}
async function readFile(file: File) {
  if (file.size > 20 * 1024 * 1024)
    throw Error(
      "Use a chat export under 20 MB. Choose “Without media” during export.",
    );
  if (!/\.zip$/i.test(file.name)) return file.text();
  const { unzipSync } = await import("fflate");
  let bytes = 0;
  const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (!/\.txt$/i.test(f.name) || f.name.includes("__MACOSX")) return false;
      bytes += f.originalSize;
      if (bytes > 20 * 1024 * 1024)
        throw Error("The text in this archive exceeds 20 MB.");
      return true;
    },
  });
  const key =
    Object.keys(zip).find((k) => /_chat\.txt$/i.test(k)) ||
    Object.keys(zip).sort((a, b) => zip[b].length - zip[a].length)[0];
  if (!key)
    throw Error(
      "No chat text found in that ZIP. Export the chat without media.",
    );
  return new TextDecoder().decode(zip[key]);
}
export default function ChatRewind() {
  const [text, set] = useState(sampleText),
    [sample, example] = useState(true),
    [order, change] = useState<Order>("auto"),
    [year, filter] = useState("All years"),
    [hidden, mask] = useState(true),
    [error, warn] = useState(""),
    [busy, loading] = useState(false),
    [color, tint] = useState(palette[0]),
    [expanded, expand] = useState(false),
    [showWords, reveal] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => analyze(text, order), [text, order]);
  const years = useMemo(
    () =>
      Array.from(
        new Set(parsed.data?.messages.map((m) => date(m.date).slice(0, 4))),
      ),
    [parsed],
  );
  const s = useMemo(
    () =>
      stats(
        (parsed.data?.messages || []).filter(
          (m) => year === "All years" || date(m.date).startsWith(year),
        ),
      ),
    [parsed, year],
  );
  const list = s.ranked;
  function alias(p: Person) {
    return hidden ? "Member " + (list.indexOf(p) + 1) : p.name;
  }
  function best(key: keyof Pick<Person, "starts" | "nights" | "emoji">) {
    return list.reduce((a, b) => (a[key] >= b[key] ? a : b));
  }
  function replace(t: string, exampleData = false) {
    set(t);
    example(exampleData);
    mask(true);
    filter("All years");
    change("auto");
    warn("");
    expand(false);
    reveal(false);
  }
  async function open(f?: File) {
    if (!f || busy) return;
    loading(true);
    try {
      const raw = await readFile(f);
      if (!raw.trim()) throw Error("This file is empty.");
      replace(raw);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Choose a WhatsApp text export.");
    } finally {
      loading(false);
    }
  }
  function save() {
    const canvas = document.createElement("canvas");
    paint(canvas, s, color);
    canvas.toBlob((b) => {
      if (b) download("chat-rewind.png", b);
      else warn("Could not render the recap.");
    });
  }
  return (
    <div
      className="chatrewind stack"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void open(e.dataTransfer.files[0]);
      }}
    >
      <div className="row cr-head">
        <div>
          <h1>Your chat, in rewind</h1>
          <p className="muted">
            Read the rhythms of a WhatsApp conversation without uploading it.
          </p>
        </div>
        <input
          type="file"
          hidden
          ref={file}
          accept=".txt,.zip"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <Upload />
          {busy ? "Reading…" : "Open chat"}
        </button>
        {sample ? null : (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => replace(sampleText(), true)}
          >
            <Trash2 />
            Clear &amp; use sample
          </button>
        )}
      </div>
      <div className="panel row cr-options">
        <span>
          <MessagesSquare />
          {sample ? "Sample conversation" : "Imported chat"}
        </span>
        <label>
          Date order
          <select
            className="field"
            value={order}
            onChange={(e) => {
              change(e.target.value as Order);
              filter("All years");
            }}
          >
            <option value="auto">Auto</option>
            <option value="dmy">Day first</option>
            <option value="mdy">Month first</option>
          </select>
        </label>
        <select
          className="field"
          aria-label="Filter by year"
          value={year}
          onChange={(e) => filter(e.target.value)}
        >
          <option>All years</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <button type="button" className="btn" onClick={() => mask(!hidden)}>
          {hidden ? <Eye /> : <EyeOff />}
          {hidden ? "Show names" : "Hide names"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {parsed.error && <p role="alert">{parsed.error}</p>}
      {parsed.data && parsed.data.skipped > 0 && (
        <p role="status">
          Skipped {parsed.data.skipped} invalid dates. Try changing the date
          order.
        </p>
      )}
      <details className="cr-instructions">
        <summary>How to import a conversation</summary>
        <p>
          In WhatsApp, open a conversation and choose Export chat from its
          settings. Export without media and drop the .txt or .zip here (20 MB
          maximum). Dates with ambiguous month and day numbers default to day
          first. Unrecognized lines may be interpreted as part of the previous
          message. Clearing the chat restores the fictional sample.
        </p>
      </details>
      {s.total > 0 && (
        <>
          <div className="cr-grid">
            <section className="cr-feature">
              <div className="cr-kicker">
                <Sparkles /> {date(s.first)} — {date(s.last!)}
              </div>
              <div className="cr-big">{fmt(s.total)}</div>
              <h2>messages exchanged</h2>
              <div role="img" className="cr-hist" aria-label="Messages by hour">
                {s.hours.map((v, i) => (
                  <i
                    className={s.peak === i ? "cr-peak" : ""}
                    style={{ height: 3 + (v / s.hours[s.peak]) * 97 + "%" }}
                    key={i}
                    title={hourLabel(i) + " · " + fmt(v) + " messages"}
                  />
                ))}
              </div>
              <div className="cr-axis">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:00</span>
              </div>
              <p>
                Peak hour <strong>{hourLabel(s.peak)}</strong> ·{" "}
                {fmt(s.hours[s.peak])} messages
              </p>
            </section>
            <div className="cr-metrics">
              {[
                {
                  icon: <Flame />,
                  title: "Longest streak",
                  num: fmt(s.streak),
                  note: "days in a row · through " + date(s.end * day),
                },
                {
                  icon: <Moon />,
                  title: "Late nights",
                  num: fmt(s.night),
                  note: "messages from midnight to 5 am",
                },
                {
                  icon: <CalendarRange />,
                  title: "Active days",
                  num: fmt(s.days.size),
                  note: date(s.busiest[0] * day) + " was busiest",
                },
                {
                  icon: <Smile />,
                  title: "Emoji count",
                  num: fmt(s.emojiCount),
                  note: fmt(s.wordCount) + " words exchanged",
                },
              ].map((card) => (
                <section key={card.title}>
                  <h3>
                    {card.icon}
                    {card.title}
                  </h3>
                  <strong>{card.num}</strong>
                  <p>{card.note}</p>
                </section>
              ))}
            </div>
          </div>
          <div className="cr-grid">
            <section className="panel cr-team">
              <h2>Who kept it going?</h2>
              <p className="muted">
                {list.length} participants · share of messages
              </p>
              <div className="cr-scroll">
                {list.slice(0, expanded ? 500 : 6).map((p, i) => (
                  <div key={i} className="cr-person">
                    <b>{alias(p)}</b>
                    <span>
                      {fmt(p.count)} · {((100 * p.count) / s.total).toFixed(1)}%
                    </span>
                    <div>
                      <i
                        style={{
                          width: (100 * p.count) / s.total + "%",
                          background: palette[i % 5],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {list.length > 6 && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => expand(!expanded)}
                >
                  {expanded
                    ? "Show less"
                    : "Show top " + Math.min(500, list.length)}
                </button>
              )}
              <div className="cr-awards">
                <p>
                  <Sunrise />
                  Most conversations started{" "}
                  <b>
                    {alias(best("starts"))} · {fmt(best("starts").starts)}
                  </b>
                </p>
                {!!s.night && (
                  <p>
                    <Moon />
                    Night owl{" "}
                    <b>
                      {alias(best("nights"))} · {fmt(best("nights").nights)}
                    </b>
                  </p>
                )}
                {!!s.emojiCount && (
                  <p>
                    <Smile />
                    Emoji fan{" "}
                    <b>
                      {alias(best("emoji"))} · {fmt(best("emoji").emoji)}
                    </b>
                  </p>
                )}
              </div>
              <p className="muted">
                The first message after eight quiet hours starts a new
                conversation. Ties go to the higher message count, then first
                appearance.
              </p>
            </section>
            <div className="stack">
              <section className="panel">
                <h2>A week in messages</h2>
                <div className="cr-week">
                  {s.week.map((v, i) => (
                    <div key={i}>
                      <small>{fmt(v)}</small>
                      <i
                        style={{
                          height: 4 + (98 * v) / Math.max(...s.week) + "px",
                        }}
                      />
                      {weekdays[i]}
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <h2>On repeat</h2>
                <div className="row cr-emojis">
                  {s.emojis.length ? (
                    s.emojis.map(([emoji, n]) => (
                      <span key={emoji}>
                        {emoji}
                        <small>{fmt(n)}</small>
                      </span>
                    ))
                  ) : (
                    <p>No emoji in this selection.</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => reveal(!showWords)}
                >
                  {showWords ? "Hide words" : "Reveal frequent words"}
                </button>
                {showWords && (
                  <div className="row cr-words">
                    {s.words.length
                      ? s.words.map(([w, n]) => (
                          <span key={w}>
                            {w} · {fmt(n)}
                          </span>
                        ))
                      : "No repeated terms found."}
                  </div>
                )}
              </section>
            </div>
          </div>
          <section className="cr-save row">
            <div>
              <h2>Take home a recap</h2>
              <p>
                The PNG includes counts and peak hour only. Names, messages and
                dates stay out.
              </p>
            </div>
            <div className="row">
              {palette.map((c) => (
                <button
                  type="button"
                  aria-label={"Recap colour " + c}
                  className="cr-color"
                  key={c}
                  aria-pressed={color === c}
                  style={{ background: c }}
                  onClick={() => tint(c)}
                />
              ))}
            </div>
            <button type="button" className="btn" onClick={save}>
              <Download />
              Download recap
            </button>
          </section>
        </>
      )}
    </div>
  );
}
