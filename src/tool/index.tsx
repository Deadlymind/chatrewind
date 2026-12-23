"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { locale, plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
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
  summarize,
  sampleText,
  day,
  type Order,
  type Person,
} from "./recap";
import { exchanged, formats, paint, recapFont } from "./presentation";
import { download } from "./files";
import { analyze, type Analysis, type Result } from "./import";
import "./tool.css";
const palette = ["#bff16c", "#fcad81", "#b8a1ff", "#ff9ecd", "#7ce2d2"];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const colors = ["Lime", "Peach", "Lavender", "Pink", "Mint"];

export default function ChatRewind() {
  const lang = useLocale();
  const { date, fmt, hourLabel, messages, percent, quantity, yearLabel } = useMemo(
    () => formats(lang),
    [lang],
  );
  const [imported, set] = useState<Analysis | null>(null),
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
  const sample = !imported;
  // Rebuild only the fictional conversation. Uploaded data stays untouched,
  // including its word counts, names, filters and masking choices.
  const parsed = useMemo(
    () => imported ?? summarize(lang === "en" ? sampleText() : sampleText(t)),
    [imported, lang],
  );
  const s = parsed.byYear.get(year) ?? parsed.all;
  const list = s.ranked;

  useEffect(() => () => {
    generation.current++;
    worker.current?.terminate();
  }, []);
  useEffect(() => {
    let current = true;
    function draw() {
      try {
        if (current && preview.current) paint(preview.current, s, color, lang);
      } catch {
        warn("Could not render the recap.");
      }
    }
    draw();
    void recapFont(lang)?.then(draw);
    return () => { current = false; };
  }, [s, color, lang]);

  function alias(p: Person) {
    return (
      <bdi translate="no">
        {hidden ? t("Member {number}", { number: fmt(p.id) }) : p.name}
      </bdi>
    );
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
    set(null);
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
  async function save() {
    const id = generation.current;
    try {
      const pending = recapFont(lang);
      if (pending) await pending;
      if (id !== generation.current || !preview.current || locale() !== lang) return;
      const canvas = pending ? document.createElement("canvas") : preview.current;
      paint(canvas, s, color, lang);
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
          <h1>Your chat in numbers</h1>
          <p className="muted">
            See when your WhatsApp chat is busiest without uploading it.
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
          <span translate="no">{t(busy ? "Reading…" : "Open chat")}</span>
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
        <span translate="no">
          <MessagesSquare />
          {t(sample ? "Sample conversation" : "Imported chat")}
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
            <option value="auto" translate="no">
              {t(source && parsed.order !== "auto"
                ? parsed.order === "mdy" ? "Auto · Month first" : "Auto · Day first"
                : "Auto")}
            </option>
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
            <option key={y} value={y}>{yearLabel(Number(y))}</option>
          ))}
        </select>
        <button type="button" className="btn" translate="no" disabled={busy} onClick={() => {
          mask(!hidden);
          reveal(false);
        }}>
          {hidden ? <Eye /> : <EyeOff />}
          {t(hidden ? "Show names" : "Hide names")}
        </button>
      </div>
      {error && <p role="alert" translate="no">{t(error)}</p>}
      {parsed.skipped > 0 && (
        <p role="status" translate="no">
          {quantity(parsed.skipped,
            "Skipped {number} invalid date. Try changing the date order.",
            "Skipped {number} invalid dates. Try changing the date order.",
          )}
        </p>
      )}
      <details className="cr-instructions">
        <summary>How to import a conversation</summary>
        <p>
          Open a chat in WhatsApp and choose “Export chat” in its settings.
          Export without media, then drop the .txt or .zip file here (up to 20 MB).
          If the day and month are ambiguous, the first number is treated as the
          day. Unrecognized lines may be included in the previous message.
          Clearing the chat here brings back the fictional sample.
        </p>
      </details>
      {s.total > 0 && (
        <>
          <div className="cr-grid">
            <section className="cr-feature">
              <div className="cr-kicker">
                <Sparkles /> <bdi>{date(s.first)}</bdi> — <bdi>{date(s.last!)}</bdi>
              </div>
              <div className="cr-big">{fmt(s.total)}</div>
              <h2 translate="no">{exchanged(s.total)}</h2>
              <div role="img" className="cr-hist" aria-label="Messages by hour">
                {s.hours.map((v, i) => (
                  <i
                    className={s.peak === i ? "cr-peak" : ""}
                    style={{ height: 3 + (v / s.hours[s.peak]) * 97 + "%" }}
                    key={i}
                    translate="no"
                    title={hourLabel(i) + " · " + messages(v)}
                  />
                ))}
              </div>
              <div className="cr-axis">
                {[0, 6, 12, 18, 23].map((hour) => (
                  <span key={hour}>{hourLabel(hour)}</span>
                ))}
              </div>
              <p translate="no">
                {t("Peak hour")} <strong><bdi>{hourLabel(s.peak)}</bdi></strong> ·{" "}
                {messages(s.hours[s.peak])}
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
                  note: plural(s.streak, "day · {date}", "days in a row · through {date}", {
                    date: date(s.end * day),
                  }),
                },
                {
                  icon: <Moon />,
                  title: "Late nights",
                  num: fmt(s.night),
                  note: plural(s.night, "message from midnight to 5 am", "messages from midnight to 5 am"),
                },
                {
                  icon: <CalendarRange />,
                  title: "Active days",
                  num: fmt(s.days.size),
                  note: t("{date} was busiest", { date: date(s.busiest[0] * day) }),
                },
                {
                  icon: <Smile />,
                  title: "Emoji count",
                  num: fmt(s.emojiCount),
                  note: quantity(s.wordCount, "{number} word exchanged", "{number} words exchanged"),
                },
              ].map((card) => (
                <section key={card.title}>
                  <h3>
                    {card.icon}
                    {card.title}
                  </h3>
                  <strong>{card.num}</strong>
                  <p translate="no">{card.note}</p>
                </section>
              ))}
            </div>
          </div>
          <div className="cr-grid">
            <section className="panel cr-team">
              <h2>Who kept it going?</h2>
              <p className="muted" translate="no">
                {quantity(list.length,
                  "{number} participant · share of messages",
                  "{number} participants · share of messages",
                )}
              </p>
              <section className="cr-scroll" tabIndex={0} aria-label="Who kept it going?">
                {list.slice(0, expanded ? 500 : 6).map((p) => (
                  <div key={p.id} className="cr-person">
                    <b>{alias(p)}</b>
                    <span>
                      {fmt(p.count)} · {percent(p.count / s.total)}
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
                  translate="no"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  {expanded
                    ? t("Show less")
                    : t("Show top {count}", { count: fmt(Math.min(500, list.length)) })}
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
                The first message after eight hours of silence starts a new
                conversation. In a tie, whoever sent more messages wins. If the
                message counts are equal, whoever wrote first wins.
              </p>
            </section>
            <div className="stack">
              <section className="panel">
                <h2>Messages by day of the week</h2>
                <section className="cr-week" tabIndex={0} aria-label="Messages by day of the week">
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
                <h2>Top emojis and words</h2>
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
                  translate="no"
                  aria-expanded={showWords}
                  onClick={() => reveal(!showWords)}
                >
                  {t(showWords ? "Hide words" : "Reveal frequent words")}
                </button>
                {showWords && (
                  <div className="row cr-words">
                    {s.words.length
                      ? s.words.map(([w, n]) => (
                          <span translate="no" key={w}>
                            {w} · {fmt(n)}
                          </span>
                        ))
                      : "No repeated words found."}
                  </div>
                )}
              </section>
            </div>
          </div>
          <section className="cr-save row">
            <div>
              <h2>Save your chat recap</h2>
              <p>
                The PNG shows only the totals and peak hour. It leaves out names,
                messages and dates.
              </p>
            </div>
            <canvas className="cr-preview" width={1080} height={1350} ref={preview} role="img" aria-label="Save your chat recap" />
            <div className="row">
              {palette.map((c, i) => (
                <button
                  type="button"
                  translate="no"
                  aria-label={t("Recap colour " + colors[i])}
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
