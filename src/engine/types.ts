/** What a message is made of. "media" is an attachment whose sort the export does not say. */
export type Kind = "text" | "photo" | "video" | "voice" | "sticker" | "gif" | "file" | "media" | "contact" | "place" | "poll" | "call" | "deleted";

/** Attachments, in the order they are listed. */
export const mediaKinds = ["photo", "video", "voice", "sticker", "gif", "file", "media"] as const satisfies readonly Kind[];
export type MediaKind = (typeof mediaKinds)[number];

export type Source = "whatsapp" | "telegram" | "meta" | "line" | "kakao" | "signal" | "text" | "table";
/** Day, month, year; or the month first, as in the United States; or a year of two digits first, as in Korea. */
export type DayOrder = "dmy" | "mdy" | "ymd";
export type Order = "auto" | DayOrder;

/** One message as a reader found it. */
export type Entry = {
  /** The time on the clock of the phone, kept as if it were UTC: no time zone may move an hour. */
  at: number;
  name: string;
  text: string;
  kind: Kind;
  /** Written once more after it had been sent. */
  edited?: boolean;
};

/** What a reader made of one file. */
export type Reading = {
  title: string;
  source: Source;
  entries: Entry[];
  /** Lines of the app itself: "Ada joined", "Messages are encrypted". */
  notices: number;
  /** Lines whose date does not exist. */
  skipped: number;
  /** How day and month were read, for formats where that can be mistaken. */
  order?: DayOrder;
  /** False when both orders would have been possible. */
  sure: boolean;
  /** For tables: which column was taken for what. */
  columns?: Columns;
};

export type ColumnRole = "date" | "time" | "name" | "text" | "none";
export type Columns = { roles: ColumnRole[]; header: string[]; sample: string[][] };

export type Message = { at: number; who: number; text: string; kind: Kind };

/** People are numbered by how much they wrote: 0 wrote the most. */
export type Chat = Omit<Reading, "entries"> & { people: string[]; messages: Message[] };

/** Marks a text that is looked up in the visitor's language where it is shown, not where it is written. */
export const label = (text: string): string => text;

/** A problem that is worth telling: `text` is looked up in the visitor's language. */
export class ReadError extends Error {
  readonly text: string;
  /** The table that could not be read by itself, for asking which column is which. */
  readonly columns?: Columns;
  constructor(text: string, columns?: Columns) {
    super(text);
    this.name = "ReadError";
    this.text = text;
    this.columns = columns;
  }
}
