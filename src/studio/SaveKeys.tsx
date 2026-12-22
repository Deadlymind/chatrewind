"use client";
import { Copy, Download, Ellipsis, Eye, EyeOff, Images, Maximize, Table2 } from "lucide-react";
import { plural, t } from "@/i18n";
import { SendMenu } from "@/kit";
import { paint, type SchemeName, schemeNames } from "@/posters/palette";
import * as say from "@/posters/say";
import type { Format } from "@/posters/scenes";
import { Menu } from "./Menu";

const formatNames: [Format, () => string][] = [
  ["story", () => t("Story")],
  ["portrait", () => t("Portrait")],
  ["square", () => t("Square")],
];
const colourName = (colour: SchemeName): string => ({ tomato: t("Tomato"), sky: t("Sky"), butter: t("Butter"), navy: t("Navy"), mint: t("Mint"), white: t("White") })[colour];

/** The proportions of all posters. */
export function FormatKeys({ format, choose }: { format: Format; choose: (format: Format) => void }) {
  return (
    <fieldset className="formats" aria-label={t("Format of all posters")}>
      {formatNames.map(([value, name]) => (
        <button key={value} type="button" aria-pressed={format === value} onClick={() => choose(value)}>
          <span data-shape={value} aria-hidden="true" />
          {name()}
        </button>
      ))}
    </fieldset>
  );
}

/** The colour of the poster on show. An ordinary day has none to choose. */
export function ColourKeys({ colour, choose }: { colour?: SchemeName; choose: (colour: SchemeName) => void }) {
  return (
    <fieldset className="colours" aria-label={t("Colour of this poster")} disabled={!colour}>
      {schemeNames.map((name) => (
        <button key={name} type="button" aria-pressed={colour === name} aria-label={colourName(name)} title={colour ? colourName(name) : t("Wind to a poster to change its colour")} style={{ background: paint[name] }} onClick={() => choose(name)} />
      ))}
    </fieldset>
  );
}

type Props = {
  count: number;
  /** How many of them have been drawn while the ZIP is made. */
  drawn?: number;
  readable: { names: number; words: number };
  store: () => void;
  storeAll: () => void;
  play: () => void;
  copyIt: () => void;
  makeFile: () => Promise<File[]>;
  storePeople: () => void;
  storeDays: () => void;
  signed: boolean;
  setSigned: (signed: boolean) => void;
};

/** Everything that leaves the page, always in this place. */
export function SaveKeys({ count, drawn, readable, store, storeAll, play, copyIt, makeFile, storePeople, storeDays, signed, setSigned }: Props) {
  const open = readable.names + readable.words > 0;
  const nothing = count ? undefined : t("There is no poster on the tape.");
  const busy = drawn !== undefined;
  return (
    <div className="save">
      <p className="save-check" role="status" data-open={open || undefined}>
        {open ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
        {say.readable(readable)}
      </p>
      <div className="save-keys" data-drawing={drawn === undefined ? undefined : ""}>
        <button type="button" className="key main save-one" onClick={store}>
          <Download size={20} aria-hidden="true" />
          Save this poster
        </button>
        <button type="button" className="key save-all" onClick={storeAll} aria-disabled={busy || !count} title={nothing} data-user-content="">
          <Images size={20} aria-hidden="true" />
          {drawn === undefined ? t("Save all as ZIP") : t("Drawing {number} of {total}", { number: Math.min(count, drawn + 1), total: count })}
        </button>
        <button type="button" className="key square save-play" onClick={play} aria-disabled={!count} aria-label={t("Play in full screen")} title={nothing ?? t("Play in full screen")}>
          <Maximize size={20} aria-hidden="true" />
        </button>
        <Menu className="key square save-more" name={t("More ways to save")} label={<Ellipsis size={22} aria-hidden="true" />}>
          <button type="button" className="menu-item" onClick={copyIt}>
            <Copy size={18} aria-hidden="true" />
            Copy this poster
          </button>
          <button type="button" className="menu-item only-phone" onClick={storeAll} aria-disabled={busy || !count} title={nothing}>
            <Images size={18} aria-hidden="true" />
            Save all as ZIP
          </button>
          <button type="button" className="menu-item" onClick={storePeople}>
            <Table2 size={18} aria-hidden="true" />
            Figures of each person as CSV
          </button>
          <button type="button" className="menu-item" onClick={storeDays}>
            <Table2 size={18} aria-hidden="true" />
            Messages of each day as CSV
          </button>
          <SendMenu className="menu-item" like={{ name: "poster.png", type: "image/png" }} make={makeFile} />
          <label className="menu-choice menu-part">
            <input type="checkbox" checked={signed} onChange={(event) => setSigned(event.target.checked)} />
            <span>Write ChatRewind on the posters</span>
          </label>
        </Menu>
      </div>
      <p className="hidden-text" role="status">
        {drawn === undefined ? null : plural(count, "Drawing {number} poster", "Drawing {number} posters", { number: count })}
      </p>
    </div>
  );
}
