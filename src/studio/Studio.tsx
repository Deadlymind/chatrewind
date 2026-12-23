"use client";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { describe } from "@/deck/describe";
import { Stage } from "@/deck/Stage";
import { colourOf, showPosters, splicesOf } from "@/deck/shown";
import { scaleOf, TapeWindow } from "@/deck/TapeWindow";
import { useFocus, useWinder } from "@/deck/useWinder";
import { DAY } from "@/engine/clock";
import { accepted } from "@/engine/open";
import { daysTable, peopleTable } from "@/engine/tables";
import type { Order } from "@/engine/types";
import { takeFiles } from "@/handover";
import { plural, rtl, t } from "@/i18n";
import { copy, type Draft, fileName, save, toast, useCommands, useDraft, useHistory, useIntake } from "@/kit";
import { paintAll, paintPoster } from "@/posters/print";
import * as say from "@/posters/say";
import { draw, drawDay, formats, type Look, readable, type TrackId, trackIds, whoIs } from "@/posters/scenes";
import { stopsOf, tracks } from "@/posters/tracks";
import { useLetters } from "@/posters/useLetters";
import type { Sample } from "@/sample-days";
import { type Arrangement, mixColours, plain, readArrangement, runningOrder } from "./arrangement";
import { renumber } from "./covering";
import { ChatsDialog, ColumnsDialog, NamesDialog } from "./Dialogs";
import { FiguresPanel } from "./FiguresPanel";
import { arrangementKey, chatKey, tellDeleted, watchChat } from "./keep";
import { HistoryKeys, LabelBar, type Seen } from "./LabelBar";
import { Messages } from "./Messages";
import type { Compare, Period } from "./period";
import { RunningOrder } from "./RunningOrder";
import { ColourKeys, FormatKeys, SaveKeys } from "./SaveKeys";
import { Story } from "./Story";
import { type Loaded, useTape } from "./useTape";
import "@/deck/deck.css";
import "./studio.css";

type Work = Arrangement & { nicknames: Record<number, string> };
/** `people` says whose the nicknames are. What was kept before 23 December 2026 does without. */
type Kept = Loaded & { period: Period; compare: Compare; nicknames: Record<number, string>; people?: string[] };
const isSame = (a: Kept, b: Kept): boolean => a.files === b.files && a.way === b.way && a.period === b.period && a.compare === b.compare && a.nicknames === b.nicknames;
type Tab = "order" | "figures" | "messages";
const covered: Seen = { names: false, words: false, dates: true };
/** A chat that nobody asked to keep. It is only in this tab, and waits here while the command palette shows another page. */
let onlyHere: Kept | undefined;

/** Something that has to be said about a file, with what can be done about it. */
function Note({ text, bad = false, close, children }: { text: string; bad?: boolean; close: () => void; children: ReactNode }) {
  return (
    <div className={bad ? "note bad" : "note"} role={bad ? "alert" : "status"}>
      <p>{text}</p>
      {children}
      <button type="button" className="note-close" aria-label={t("Close")} onClick={close}>
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Studio({ english }: { english: Sample }) {
  const tape = useTape(english);
  const { contents, figures, chat, period, compare, busy, problem, choices } = tape;
  const letters = useLetters();
  const right = rtl();
  const [seen, see] = useState<Seen>(covered);
  const work = useHistory<Work>({ ...plain, nicknames: {} });
  const { order: arranged, off, colours, format, signed, nicknames } = work.value;
  const [keep, setKeep] = useState(false);
  const [tab, setTab] = useState<Tab>("order");
  const [hits, setHits] = useState<ReadonlyMap<number, number>>();
  const [story, setStory] = useState<number>();
  const [asking, setAsking] = useState<"names" | "columns">();
  const [drawn, setDrawn] = useState<number>();

  /* What is on the tape. */
  const length = figures.perDay.length;
  const grain = figures.bars.size;
  const { look, order, posters, splices, places } = useMemo(() => {
    const look: Look = { format, ...seen, nicknames, signed, rtl: right };
    const stops = stopsOf(figures, look, trackIds, 44 / scaleOf(length, grain).day);
    const posters = showPosters(
      figures,
      look,
      stops.filter(({ track }) => !off.includes(track)),
      colours,
    );
    return { look, order: runningOrder(arranged, stops), posters, splices: splicesOf(posters, colours), places: posters.map(({ place }) => place) };
    // biome-ignore lint/correctness/useExhaustiveDependencies: another language or a late font changes the lines on the posters
  }, [figures, length, grain, format, seen, nicknames, signed, right, off, colours, arranged, letters]);
  const sequence = useMemo(() => order.flatMap((id) => posters.filter(({ track }) => track === id)), [order, posters]);
  const seenOn = useMemo(() => {
    const plainLook: Look = { ...look, names: false, words: false, nicknames: {} };
    return readable(
      posters.map(({ scene }) => scene),
      posters.map(({ track }) => draw(track, figures, plainLook, colourOf(track, colours))),
      figures,
    );
  }, [posters, look, figures, colours]);

  /* The tape itself. */
  const end = posters.find(({ track }) => track === "total")?.place ?? length - grain / 2;
  const winder = useWinder(length, places, end, grain);
  const focus = useFocus(winder);
  /** What was on the tape until now: the poster on show stays on show when it is spliced anew. */
  const laid = useRef(posters);
  const under = laid.current.find(({ place }) => Math.abs(place - focus) < 0.3 * winder.grain)?.track;
  // Known by its name first: with new figures its place is another one before the tape has moved there.
  const current = posters.find(({ track }) => track === under) ?? posters.find(({ place }) => Math.abs(place - focus) < 0.3 * grain);
  const day = figures.first + Math.min(length - 1, Math.floor(focus));
  /** A poster that will be on the tape in a moment. */
  const goal = useRef<TrackId | undefined>(undefined);
  const inside = useRef(chat?.contents);
  const measured = useRef(figures.perDay);
  useEffect(() => {
    // Another chat begins with the whole tape. Another period, or the sample in another language, does not.
    const another = inside.current !== chat?.contents;
    const changed = measured.current !== figures.perDay;
    inside.current = chat?.contents;
    measured.current = figures.perDay;
    const wanted = posters.find(({ track }) => track === goal.current);
    const onShow = laid.current.find(({ place }) => Math.abs(place - winder.focus) < 0.3 * winder.grain)?.track;
    const same = posters.find(({ track }) => track === onShow)?.place;
    laid.current = posters;
    winder.load(length, places, another || (changed && same === undefined) ? end : same, grain);
    if (wanted) {
      goal.current = undefined;
      winder.wind(wanted.place);
    }
  }, [winder, chat?.contents, figures.perDay, length, grain, posters, places, end]);

  const go = (track: TrackId) => {
    const there = posters.find((poster) => poster.track === track);
    if (there) winder.wind(there.place);
    else {
      goal.current = track;
      work.set((now) => ({ ...now, off: now.off.filter((id) => id !== track) }));
    }
  };
  const leaf = (by: 1 | -1) => {
    const at = sequence.findIndex(({ track }) => track === current?.track);
    const next = at < 0 ? winder.beside(by) : sequence[(at + by + sequence.length) % sequence.length].place;
    if (next !== undefined) winder.wind(next);
  };
  const include = (track: TrackId, on: boolean) => {
    if (!on && track === current?.track && sequence.length > 1) goal.current = sequence[(sequence.indexOf(current) + 1) % sequence.length].track;
    if (on) goal.current = track;
    work.set((now) => ({ ...now, off: on ? now.off.filter((id) => id !== track) : [...now.off, track] }));
  };
  const cutHere = (at: number) => {
    goal.current = "versus";
    if (off.includes("versus")) work.set((now) => ({ ...now, off: now.off.filter((id) => id !== "versus") }));
    void tape.measure(period, { kind: "cut", day: at });
  };

  /* The chat comes in. */
  const claimed = useRef(false);
  /** The work as it is now. Reading a file takes a while, and what is changed meanwhile stays. */
  const latest = useRef(work.value);
  useEffect(() => {
    latest.current = work.value;
  });
  /** Goes on from here, with nothing to undo. */
  const restart = (change: Partial<Work>) => {
    latest.current = { ...latest.current, ...change };
    work.reset(latest.current);
  };
  const open = useMemo<Kept | null>(() => (chat ? { files: chat.files, way: chat.way, period, compare, nicknames, people: chat.contents.people } : null), [chat, period, compare, nicknames]);
  const now = keep ? open : null;
  /** What came back from an earlier visit. As long as nothing in it changes, it is not written again. */
  const [restored, setRestored] = useState<Kept>();
  if (restored && (!keep || (now && !isSame(now, restored)))) setRestored(undefined);
  const drafts: Draft = useDraft<Kept>(chatKey, restored ? null : now, (value) => {
    // A file that was just handed over goes before the one from last time. Later on somebody asks for it: the chat of another tab.
    if (claimed.current && !drafts.ready) return;
    claimed.current = true;
    setKeep(true);
    void bring(value, value).then((opened) => opened && setRestored(value));
  });
  const arrangement = useMemo<Arrangement>(() => ({ order: arranged, off, colours, format, signed }), [arranged, off, colours, format, signed]);
  const [touched, setTouched] = useState(false);
  if (!touched && (work.canUndo || work.canRedo)) setTouched(true);
  useDraft<unknown>(arrangementKey, touched ? arrangement : null, (stored) => {
    setTouched(true);
    restart({ order: undefined, ...readArrangement(stored) });
  });

  /** Puts a chat on the tape. `before` is what is known of it from earlier; `same` says that it is there already and is only read in another way. */
  const bring = async (loaded: Loaded, before: Partial<Pick<Kept, "period" | "compare" | "nicknames" | "people">> = {}, same = false): Promise<boolean> => {
    claimed.current = true;
    const opened = await tape.open(loaded, before);
    if (!opened) return false;
    setHits(undefined);
    const given = same ? latest.current.nicknames : (before.nicknames ?? {});
    const nicknames = renumber(given, (same ? contents.people : before.people) ?? opened.people, opened.people);
    if (same) {
      if (nicknames !== given) restart({ nicknames });
      return true;
    }
    restart({ nicknames });
    see((now) => ({ ...covered, dates: now.dates }));
    setTab("order");
    return true;
  };
  /** Another chat has to be kept by another decision. The one that was kept stays on the device until then: somebody asked for that. */
  const take = async (loaded: Loaded) => {
    if (await bring(loaded)) setKeep(false);
  };
  const takeFrom = (files: File[]) => void take({ files, way: { order: "auto" } });
  const intake = useIntake({ accept: accepted, multiple: true, dropText: t("Drop the chat to rewind it"), onFiles: takeFrom });
  const again = (way: Partial<Loaded["way"]>) => chat && void bring({ files: chat.files, way: { ...chat.way, ...way } }, { period, compare }, true);
  const forget = () => void drafts.forget().then(tellDeleted);
  const eject = () => {
    tape.eject();
    see(covered);
    restart({ nicknames: {} });
    if (!keep) return;
    // Nothing of a chat that was kept is left on the device. For as long as the message stands, it can be had back.
    setKeep(false);
    forget();
    const kept = now;
    const back = () => kept && void bring(kept, kept).then((opened) => opened && setKeep(true));
    toast(t("The chat that was kept on this device has been deleted."), { action: kept ? { label: t("Undo"), onClick: back } : undefined });
  };
  useEffect(() => {
    if (!keep || !drafts.refused) return;
    setKeep(false);
    toast.error(t("This browser does not let the page keep the chat."), { description: t("The storage may be full, or this is a private window.") });
  }, [keep, drafts.refused]);
  // What is kept can be deleted on the privacy page or in another tab. The chat stays open here, and a later change must not write it back.
  useEffect(() => {
    if (!keep || drafts.savedAt === null) return;
    return watchChat(() => {
      setKeep(false);
      toast(t("The chat that was kept on this device has been deleted."));
    });
  }, [keep, drafts.savedAt]);
  const [waiting] = useState(() => onlyHere);
  // As long as a chat is only here, the other design and every link open beside it.
  useEffect(() => {
    onlyHere = (!keep && open) || undefined;
    window.loadoutOpenWork = onlyHere !== undefined;
  }, [open, keep]);

  // What the front page or a link asks for: some files, a poster, a day or a cut. Without files the chat goes on that was here before.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once, on arrival
  useEffect(() => {
    const files = takeFiles();
    if (files) takeFrom(files);
    else if (waiting) void bring(waiting, waiting);
    const address = new URL(location.href);
    const [poster, at, cut] = ["poster", "day", "cut"].map((name) => address.searchParams.get(name));
    if (!poster && !at) return;
    for (const name of ["poster", "day", "cut"]) address.searchParams.delete(name);
    history.replaceState(history.state, "", address);
    if (files) return;
    const place = posters.find(({ track }) => track === poster)?.place ?? (at ? winder.settling(Number(at) - 0.5, 1) : undefined);
    const cutDay = cut ? Math.floor(Date.parse(cut) / DAY) : Number.NaN;
    if (poster === "versus") {
      if (cutDay > figures.first && cutDay <= figures.last) cutHere(cutDay);
      else go("versus");
    } else if (place !== undefined && Number.isFinite(place)) winder.jump(place);
    else if (poster === "words") {
      // The word of the month is on the tape as soon as the words may be seen.
      goal.current = "words";
      see({ ...covered, words: true });
    }
  }, []);

  /* What goes out. */
  const scene = () => (current ? current.scene : drawDay(figures, look, day));
  const title = current ? current.title : seen.dates ? say.date(day) : t("A day");
  const failed = () => toast.error(t("The picture could not be made."), { description: t("Try the square format, or close other tabs and try again.") });
  /** Drawing takes a moment, and a second click in it means the same poster. */
  const drawing = useRef(false);
  const store = async () => {
    if (drawing.current) return;
    drawing.current = true;
    try {
      save(await paintPoster(scene()), fileName(title, "png"));
    } catch {
      failed();
    } finally {
      drawing.current = false;
    }
  };
  // The name of a chat is often the name of a person: it goes into a file name only with the names.
  const together = seen.names && contents.title ? contents.title : t("Posters");
  const storeAll = async () => {
    if (drawn !== undefined || !sequence.length) return;
    setDrawn(0);
    try {
      save(
        await paintAll(
          sequence.map((poster) => ({ scene: poster.scene, name: fileName(poster.title, "png") })),
          setDrawn,
        ),
        fileName(together, "zip"),
      );
    } catch {
      failed();
    } finally {
      setDrawn(undefined);
    }
  };
  const table = (text: string, name: string) => save(new Blob([text], { type: "text/csv" }), fileName(name, "csv"));
  const storePeople = () =>
    table(
      peopleTable(figures, (id) => whoIs(figures, look, id), [t("Name"), t("Messages"), t("Words"), t("Conversations started"), t("First answers"), t("Usual reply time in seconds"), t("Messages after midnight"), t("Emoji"), t("Attachments"), t("Links")]),
      t("Figures of each person"),
    );
  const storeDays = () => table(daysTable(figures, [t("Day"), t("Messages")]), t("Messages of each day"));
  const play = async () => {
    if (!sequence.length) return;
    const at = Math.max(0, sequence.findIndex(({ track }) => track === current?.track));
    // The whole screen where the browser gives it. Where it does not, the story covers the window.
    const whole = document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => undefined);
    await Promise.race([whole, new Promise((resolve) => setTimeout(resolve, 400))]);
    setStory(at);
  };

  const find = () => {
    // The field is on the page only when its panel is open.
    flushSync(() => setTab("messages"));
    const field = document.querySelector<HTMLInputElement>("[data-search-field]");
    field?.focus();
    field?.select();
  };

  const chatGroup = t("Chat");
  const posterGroup = t("Posters");
  useCommands([
    { id: "open", title: t("Open a chat"), group: chatGroup, keys: "mod+o", run: intake.pick, also: "import file whatsapp telegram" },
    { id: "search", title: t("Search in the messages"), group: chatGroup, keys: "/", run: find },
    { id: "names", title: seen.names ? t("Cover the names") : t("Uncover the names"), group: chatGroup, run: () => see({ ...seen, names: !seen.names }) },
    { id: "words", title: seen.words ? t("Cover the words") : t("Uncover the words"), group: chatGroup, run: () => see({ ...seen, words: !seen.words }) },
    { id: "nicknames", title: t("Write nicknames"), group: chatGroup, run: () => setAsking("names") },
    { id: "next", title: t("Next poster"), group: posterGroup, keys: "right", run: () => leaf(1) },
    { id: "before", title: t("Previous poster"), group: posterGroup, keys: "left", run: () => leaf(-1) },
    { id: "play", title: t("Play in full screen"), group: posterGroup, keys: "space", run: () => void play(), when: sequence.length > 0 },
    { id: "save", title: t("Save this poster"), group: posterGroup, keys: "mod+s", run: () => void store(), also: "download png picture" },
    { id: "save-all", title: t("Save all as ZIP"), group: posterGroup, keys: "mod+shift+s", run: () => void storeAll(), when: sequence.length > 0 && drawn === undefined },
    { id: "copy", title: t("Copy this poster"), group: posterGroup, run: () => void copy(paintPoster(scene()), t("Copied the poster")) },
    { id: "mix", title: t("Mix the colours"), group: posterGroup, run: () => work.set({ ...work.value, colours: mixColours(order) }) },
    { id: "cut", title: t("Cut the tape here"), group: posterGroup, run: () => cutHere(day), when: day > figures.first },
    { id: "undo", title: t("Undo"), group: posterGroup, keys: "mod+z", run: work.undo, when: work.canUndo },
    { id: "redo", title: t("Redo"), group: posterGroup, keys: ["mod+shift+z", "mod+y"], run: work.redo, when: work.canRedo },
  ]);

  const speak = useCallback((position: number) => describe(figures, posters, position), [figures, posters]);
  /** The first message worth reading for a poster. */
  const moment = !current
    ? day * DAY
    : current.track === "hour"
      ? figures.hour.at
      : current.track === "silence"
        ? figures.silences[0].from - 600_000
        : tracks[current.track].at(figures) * DAY;
  /** What has to be said about the dates of a file, until it is put away. */
  const [heard, setHeard] = useState<typeof contents>();
  const doubt =
    !chat || heard === contents
      ? undefined
      : contents.skipped
        ? plural(contents.skipped, "{number} line has a date that does not exist and was left out. Perhaps day and month are the other way round.", "{number} lines have a date that does not exist and were left out. Perhaps day and month are the other way round.", { number: say.number(contents.skipped) })
        : contents.sure
          ? undefined
          : contents.order === "mdy"
            ? t("It is not certain whether day or month comes first in this file. It was read with the month first.")
            : contents.order === "ymd"
              ? t("It is not certain whether day or year comes first in this file. It was read with the year first.")
              : t("It is not certain whether day or month comes first in this file. It was read with the day first.");
  const wrongOrder: Order = contents.order === "dmy" ? "mdy" : "dmy";
  return (
    <div className="studio" data-tab={tab} data-busy={busy ? "" : undefined} style={{ "--shape": 1080 / formats[format] } as CSSProperties}>
      {intake.field}
      <LabelBar
        contents={contents}
        figures={figures}
        sample={!chat}
        period={period}
        choosePeriod={(next) => void tape.measure(next, compare.kind === "cut" ? { kind: "halves" } : compare)}
        seen={seen}
        see={see}
        order={chat?.way.order ?? "auto"}
        chooseOrder={(next) => again({ order: next })}
        askColumns={contents.columns ? () => setAsking("columns") : undefined}
        keep={keep}
        setKeep={(next) => {
          setKeep(next);
          if (!next) forget();
        }}
        pick={intake.pick}
        eject={eject}
        history={work}
      />
      <div className="studio-notes">
        {problem ? (
          <Note bad text={t(problem.text)} close={tape.dismiss}>
            {problem.columns ? (
              <button type="button" className="key slim" onClick={() => setAsking("columns")}>
                Choose the columns
              </button>
            ) : (
              <a className="key slim" href="/guide/#sources">
                How to get a chat out of its app
              </a>
            )}
          </Note>
        ) : null}
        {doubt ? (
          <Note text={doubt} close={() => setHeard(contents)}>
            <button type="button" className="key slim" onClick={() => again({ order: wrongOrder })}>
              {wrongOrder === "mdy" ? t("Read with the month first") : t("Read with the day first")}
            </button>
          </Note>
        ) : null}
      </div>
      {/* Everything stands in the order in which a phone shows it, so that nothing is pushed aside while the page arrives. */}
      <FormatKeys format={format} choose={(next) => work.set((now) => ({ ...now, format: next }))} />
      <div className="deck-stage">
        <Stage winder={winder} figures={figures} look={look} posters={posters} leaf={leaf} />
        <button type="button" className="key leaf before" aria-label={t("Previous poster")} onClick={() => leaf(-1)}>
          <ChevronLeft size={26} aria-hidden="true" />
        </button>
        <button type="button" className="key leaf after" aria-label={t("Next poster")} onClick={() => leaf(1)}>
          <ChevronRight size={26} aria-hidden="true" />
        </button>
        <HistoryKeys history={work} className="only-phone" />
        {busy ? (
          <div className="busy" role="status">
            <p>{busy.doing === "reading" ? t("Reading the chat") : t("Counting")}</p>
            <progress value={busy.done} max={1} aria-label={busy.doing === "reading" ? t("Reading the chat") : t("Counting")} />
            <strong data-user-content="">{busy.done === undefined ? "" : say.percent(Math.floor(busy.done * 100), 100)}</strong>
            <button type="button" className="key slim" onClick={tape.stop}>
              Cancel
            </button>
          </div>
        ) : null}
      </div>
      <TapeWindow winder={winder} first={figures.first} days={length} bars={figures.bars} splices={splices} hits={hits} describe={speak} cut={posters.some(({ track }) => track === "versus") ? figures.parts?.[1].first : undefined} onSpace={() => void play()} />
      <ColourKeys colour={current ? colourOf(current.track, colours) : undefined} choose={(colour) => current && work.set((now) => ({ ...now, colours: { ...now.colours, [current.track]: colour } }))} />
      <fieldset className="tabs" aria-label={t("What is shown beside the poster")}>
        <button type="button" aria-pressed={tab === "order"} onClick={() => setTab("order")}>
          Posters
        </button>
        <button type="button" className="tab-figures" aria-pressed={tab === "figures"} onClick={() => setTab("figures")}>
          Figures
        </button>
        <button type="button" aria-pressed={tab === "messages"} onClick={() => setTab("messages")}>
          Messages
        </button>
      </fieldset>
      <RunningOrder
        figures={figures}
        look={look}
        order={order}
        arranged={arranged !== undefined}
        off={off}
        colours={colours}
        current={current?.track}
        go={go}
        reorder={(next) => work.set((now) => ({ ...now, order: next }))}
        include={include}
        mix={() => work.set((now) => ({ ...now, colours: mixColours(order) }))}
      />
      <Messages key={`${contents.title} ${contents.total}`} tape={tape} figures={figures} look={look} moment={moment} open={tab === "messages"} go={(to) => winder.wind(to - figures.first + 0.5)} setHits={setHits} />
      <FiguresPanel figures={figures} contents={contents} look={look} track={current?.track} day={day} colours={colours} compare={compare} setCompare={(next) => void tape.measure(period, next)} read={() => setTab("messages")} cutHere={cutHere} nameThem={() => setAsking("names")} />
      <SaveKeys
        count={sequence.length}
        drawn={drawn}
        readable={seenOn}
        store={() => void store()}
        storeAll={() => void storeAll()}
        play={() => void play()}
        copyIt={() => void copy(paintPoster(scene()), t("Copied the poster"))}
        makeFile={async () => [new File([await paintPoster(scene())], fileName(title, "png"), { type: "image/png" })]}
        storePeople={storePeople}
        storeDays={storeDays}
        signed={signed}
        setSigned={(next) => work.set((now) => ({ ...now, signed: next }))}
      />
      {story === undefined || !sequence.length ? null : (
        <Story
          posters={sequence}
          start={story}
          close={(last) => {
            setStory(undefined);
            winder.wind(sequence[Math.min(last, sequence.length - 1)].place);
          }}
        />
      )}
      {choices ? (
        <ChatsDialog
          choices={choices.list}
          close={tape.leave}
          choose={(pick) => {
            tape.leave();
            void take({ files: choices.files, way: { ...choices.way, pick } });
          }}
        />
      ) : null}
      {asking === "names" ? <NamesDialog figures={figures} nicknames={nicknames} write={(next) => work.set((now) => ({ ...now, nicknames: next }), "nicknames")} close={() => setAsking(undefined)} /> : null}
      {asking === "columns" && (problem?.columns ?? contents.columns) ? (
        <ColumnsDialog
          columns={(problem?.columns ?? contents.columns) as NonNullable<typeof contents.columns>}
          close={() => setAsking(undefined)}
          use={(columns) => {
            setAsking(undefined);
            if (problem?.columns) void take({ files: problem.loaded.files, way: { ...problem.loaded.way, columns } });
            else if (chat) void bring({ files: chat.files, way: { ...chat.way, columns } });
          }}
        />
      ) : null}
    </div>
  );
}
