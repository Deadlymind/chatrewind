"use client";
import { useEffect, useRef, useState } from "react";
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
  summarize,
  sampleText,
  paint,
  day,
  type Order,
  type Person,
} from "./recap";
import { download } from "./files";
import { analyze, type Result } from "./import";
import "./tool.css";
const date = (n: number) => new Date(n).toISOString().slice(0, 10);
const palette = ["#bff16c", "#fcad81", "#b8a1ff", "#ff9ecd", "#7ce2d2"];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const colors = ["Lime", "Peach", "Lavender", "Pink", "Mint"];
const example = () => summarize(sampleText());

export default function ChatRewind() {
  const [parsed, set] = useState(example),
    [source, setSource] = useState<File | null>(null),
    [order, change] = useState<Order>("auto"),
    [year, filter] = useState("All years"),
    [hidden, mask] = useState(true),
    [error, warn] = useState(""),
    [busy, loading] = useState(false),
    [color, tint] = useState(palette[0]),
    [expanded, expand] = useState(false),
    [showWords, reveal] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const worker = useRef<Worker | null>(null);
  const generation = useRef(0);
  const sample = !source;
  const s = parsed.byYear.get(year) ?? parsed.all;
  const list = s.ranked;

  useEffect(() => () => {
    generation.current++;
    worker.current?.terminate();
  }, []);
  useEffect(() => {
    try {
      if (preview.current) paint(preview.current, s, color);
    } catch {
      warn("Could not render the recap.");
    }
  }, [s, color]);

  function alias(p: Person) {
    return hidden ? <>Member {p.id}</> : <bdi translate="no">{p.name}</bdi>;
  }
  function best(key: keyof Pick<Person, "starts" | "nights" | "emoji">) {
    return list.reduce((a, b) => (a[key] >= b[key] ? a : b));
  }
  function conceal() {
    mask(true);
    reveal(false);
    expand(false);
    warn("");
  }
  function clear() {
    generation.current++;
    worker.current?.terminate();
    worker.current = null;
    loading(false);
    conceal();
    setSource(null);
    set(example());
    filter("All years");
    change("auto");
  }
  function open(f?: File, sort: Order = "auto") {
    if (busy || !f) return;
    const id = ++generation.current;
    conceal();
    loading(true);
    function finish(result: Result) {
      if (generation.current !== id) return;
      worker.current?.terminate();
      worker.current = null;
      loading(false);
      if (!result.data) {
        warn(result.error);
        return;
      }
      set(result.data);
      setSource(f ?? null);
      filter("All years");
      change(sort);
    }
    // Retain only the local file handle and aggregate results between imports.
    const fallback = () => { void analyze(f, sort).then(finish); };
    try {
      const job = new Worker(new URL("./worker.ts", import.meta.url));
      worker.current = job;
      job.onmessage = ({ data }: MessageEvent<Result>) => finish(data);
      job.onerror = (event) => {
        event.preventDefault();
        job.terminate();
        if (generation.current === id) fallback();
      };
      job.postMessage({ file: f, order: sort });
    } catch {
      fallback();
    }
  }
  function save() {
    const canvas = preview.current;
    if (!canvas) return;
    const id = generation.current;
    try {
      paint(canvas, s, color);
      canvas.toBlob((b) => {
        if (id !== generation.current) return;
        if (b) download("chat-rewind.png", b);
        else warn("Could not render the recap.");
      });
    } catch {
      warn("Could not render the recap.");
    }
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
        {sample && !busy ? null : (
          <button
            type="button"
            className="btn"
            onClick={clear}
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
            disabled={busy}
            onChange={(e) => {
              const next = e.target.value as Order;
              if (source) open(source, next);
              else change(next);
            }}
          >
            <option value="auto">Auto{source && parsed.order !== "auto" && <> · {parsed.order === "mdy" ? "Month first" : "Day first"}</>}</option>
            <option value="dmy">Day first</option>
            <option value="mdy">Month first</option>
          </select>
        </label>
        <select
          className="field"
          aria-label="Filter by year"
          value={year}
          disabled={busy}
          onChange={(e) => {
            filter(e.target.value);
            reveal(false);
            expand(false);
          }}
        >
          <option value="All years">All years</option>
          {Array.from(parsed.byYear.keys()).map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <button type="button" className="btn" disabled={busy} onClick={() => {
          mask(!hidden);
          reveal(false);
        }}>
          {hidden ? <Eye /> : <EyeOff />}
          {hidden ? "Show names" : "Hide names"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {parsed.skipped > 0 && (
        <p role="status">
          Skipped {parsed.skipped} invalid dates. Try changing the date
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
              <details className="cr-hourly">
                <summary>Messages by hour</summary>
                <div className="row">
                  {s.hours.map((count, hour) => (
                    <span key={hourLabel(hour)} dir="ltr">{hourLabel(hour)} · {fmt(count)}</span>
                  ))}
                </div>
              </details>
            </section>
            <div className="cr-metrics">
              {[
                {
                  icon: <Flame />,
                  title: "Longest streak",
                  num: fmt(s.streak),
                  note: <>days in a row · through <bdi>{date(s.end * day)}</bdi></>,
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
                  note: <><bdi>{date(s.busiest[0] * day)}</bdi> was busiest</>,
                },
                {
                  icon: <Smile />,
                  title: "Emoji count",
                  num: fmt(s.emojiCount),
                  note: <><bdi>{fmt(s.wordCount)}</bdi> words exchanged</>,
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
              <section className="cr-scroll" tabIndex={0} aria-label="Who kept it going?">
                {list.slice(0, expanded ? 500 : 6).map((p) => (
                  <div key={p.id} className="cr-person">
                    <b>{alias(p)}</b>
                    <span>
                      {fmt(p.count)} · {((100 * p.count) / s.total).toFixed(1)}%
                    </span>
                    <div>
                      <i
                        style={{
                          width: (100 * p.count) / s.total + "%",
                          background: palette[(p.id - 1) % palette.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </section>
              {list.length > 6 && (
                <button
                  type="button"
                  className="btn"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  {expanded
                    ? "Show less"
                    : <>Show top {Math.min(500, list.length)}</>}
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
                <section className="cr-week" tabIndex={0} aria-label="A week in messages">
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
                </section>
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
                  disabled={busy}
                  aria-expanded={showWords}
                  onClick={() => reveal(!showWords)}
                >
                  {showWords ? "Hide words" : "Reveal frequent words"}
                </button>
                {showWords && (
                  <div className="row cr-words">
                    {s.words.length
                      ? s.words.map(([w, n]) => (
                          <span translate="no" key={w}>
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
            <canvas className="cr-preview" width={1080} height={1350} ref={preview} role="img" aria-label="Take home a recap" />
            <div className="row">
              {palette.map((c, i) => (
                <button
                  type="button"
                  aria-label={"Recap colour " + colors[i]}
                  className="cr-color"
                  key={c}
                  aria-pressed={color === c}
                  style={{ background: c }}
                  onClick={() => tint(c)}
                />
              ))}
            </div>
            <button type="button" className="btn" disabled={busy} onClick={save}>
              <Download />
              Download recap
            </button>
          </section>
        </>
      )}
    </div>
  );
}
