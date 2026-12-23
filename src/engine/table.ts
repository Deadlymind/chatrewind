// Chats that come as a table or as a list of records: the columns are recognised by what is in them.
import { sort } from "./kinds";
import { clockOf, momentOf, orderOf, readMoment, type Stamp } from "./stamp";
import type { ColumnRole, Columns, DayOrder, Entry, Order, Reading } from "./types";

export function rowsOf(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.length > 1 || row[0].trim()) rows.push(row);
    row = [];
    cell = "";
  };
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (letter === '"' && !cell) quoted = true;
    else if (letter === separator) {
      row.push(cell);
      cell = "";
    } else if (letter === "\n") endRow();
    else if (letter !== "\r") cell += letter;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** The sign that splits most lines into the same number of pieces. */
export function separatorOf(text: string): string | undefined {
  const lines = text.slice(0, 40_000).split("\n").slice(0, 60).filter((line) => line.trim());
  let best: { sign: string; score: number } | undefined;
  for (const sign of ["\t", ",", ";", "|"]) {
    const counts = lines.map((line) => rowsOf(line, sign)[0]?.length ?? 1);
    const usual = [...counts].sort((a, b) => a - b)[Math.floor(counts.length / 2)] ?? 1;
    if (usual < 3) continue;
    const score = counts.filter((count) => count === usual).length / counts.length;
    if (score > (best?.score ?? 0.45)) best = { sign, score };
  }
  return best?.sign;
}

const headed: [ColumnRole, RegExp][] = [
  ["date", /^(?:date|datum|fecha|data|tarih|дата|日付|日期|날짜|timestamp|datetime|sent|date_?sent|sent_?at|created(?:_?at)?)\b|timestamp|date.?time/i],
  ["time", /^(?:time|zeit|uhrzeit|hora|heure|ora|saat|время|час|時刻|时间|시간)$/i],
  ["name", /^(?:from|sender|name|author|user|who|absender|von|de|remitente|expéditeur|mittente|gönderen|отправитель)\b|sender|author|user_?name|contact/i],
  ["text", /^(?:message|text|body|content|nachricht|mensaje|mensagem|messaggio|mesaj|сообщение|текст)\b|message|content|body/i],
];

const share = (cells: string[], test: (cell: string) => boolean): number => {
  const filled = cells.filter((cell) => cell.trim());
  return filled.length ? filled.filter(test).length / filled.length : 0;
};

/** Says what every column is, from its heading and from what stands in it. */
function guessColumns(rows: string[][]): { roles: ColumnRole[]; header: boolean } {
  const width = Math.max(...rows.slice(0, 200).map((row) => row.length));
  const isMoment = (cell: string) => readMoment(cell) !== undefined;
  const header = rows.length > 1 && !(rows[0] ?? []).some(isMoment) && rows.slice(1, 40).some((row) => row.some(isMoment));
  const body = rows.slice(header ? 1 : 0, 400);
  const columns = Array.from({ length: width }, (_, index) => {
    const cells = body.map((row) => row[index] ?? "");
    const filled = cells.filter((cell) => cell.trim());
    const different = new Set(filled).size;
    const heading = header ? (rows[0][index] ?? "").trim() : "";
    const says = (role: ColumnRole) => (headed.find(([one]) => one === role)?.[1].test(heading) ? 0.6 : 0);
    const mean = filled.reduce((sum, cell) => sum + cell.length, 0) / Math.max(1, filled.length);
    const moments = share(cells, isMoment);
    return {
      date: moments > 0.7 ? moments + says("date") : 0,
      time: moments < 0.3 && share(cells, (cell) => clockOf(cell) >= 0) > 0.8 ? 1 + says("time") : 0,
      name: moments > 0.5 || mean > 60 || !filled.length ? 0 : says("name") + (different <= Math.max(2, filled.length * 0.5) && different > 1 ? 0.6 : 0) + (share(cells, (cell) => /\p{L}{2}/u.test(cell)) > 0.8 ? 0.2 : 0),
      text: moments > 0.5 || !filled.length ? 0 : says("text") + Math.min(0.5, mean / 80) + (different / Math.max(1, filled.length)) * 0.3 + (share(cells, (cell) => /\s/.test(cell.trim())) > 0.3 ? 0.2 : 0),
    };
  });
  const roles: ColumnRole[] = columns.map(() => "none");
  for (const role of ["date", "time", "text", "name"] as const) {
    let best = -1;
    columns.forEach((column, index) => {
      if (roles[index] === "none" && column[role] > 0 && (best < 0 || column[role] > columns[best][role])) best = index;
    });
    if (best >= 0) roles[best] = role;
  }
  return { roles, header };
}

/** What is known about the columns, to show it to somebody who knows better. */
export function columnsOf(rows: string[][], roles?: ColumnRole[]): Columns {
  const guess = guessColumns(rows);
  return { roles: roles ?? guess.roles, header: guess.header ? rows[0] : [], sample: rows.slice(guess.header ? 1 : 0, 6) };
}

export function readTable(rows: string[][], order: Order, chosen?: ColumnRole[]): Omit<Reading, "title"> | undefined {
  if (rows.length < 2) return undefined;
  const guess = guessColumns(rows);
  const roles = chosen ?? guess.roles;
  const [date, time, name, text] = (["date", "time", "name", "text"] as const).map((role) => roles.indexOf(role));
  if (!chosen && (date < 0 || text < 0)) return undefined;
  const body = rows.slice(guess.header ? 1 : 0);
  const columns: Columns = { roles, header: guess.header ? rows[0] : [], sample: body.slice(0, 5) };
  const moments = body.map((row) => {
    const found = date < 0 ? undefined : readMoment(row[date] ?? "");
    if (!found || "at" in found || time < 0) return found;
    const clock = clockOf(row[time] ?? "");
    return { ...found, time: clock < 0 ? found.time : clock };
  });
  const guessed = orderOf(moments.filter((moment): moment is Stamp => moment !== undefined && !("at" in moment)));
  const used: DayOrder = order === "auto" ? guessed.order : order;
  const entries: Entry[] = [];
  let skipped = 0;
  let notices = 0;
  let dated = 0;
  body.forEach((row, index) => {
    const moment = moments[index];
    let at: number | undefined;
    if (moment && "at" in moment) at = moment.at;
    else if (moment) {
      at = momentOf(moment, order === "auto" ? (guessed.each?.[dated] ?? used) : used);
      dated += 1;
    }
    const said = sort(text < 0 ? "" : (row[text] ?? ""));
    if (at === undefined) skipped += 1;
    else if (!said) notices += 1;
    else entries.push({ at, name: (name < 0 ? "" : (row[name] ?? "")).trim() || "?", ...said });
  });
  return { source: "table", entries, notices, skipped, order: used, sure: guessed.sure || order !== "auto", columns };
}

/** Records from a JSON file as rows, with inner fields as "author.name". */
export function rowsOfRecords(records: readonly unknown[]): string[][] {
  const flat = records.map((record) => {
    const cells = new Map<string, string>();
    const visit = (value: unknown, key: string, depth: number) => {
      if (typeof value === "string" || typeof value === "number") cells.set(key, String(value));
      else if (typeof value === "object" && value !== null && !Array.isArray(value) && depth < 2) for (const [inner, one] of Object.entries(value)) visit(one, key ? `${key}.${inner}` : inner, depth + 1);
    };
    visit(record, "", 0);
    return cells;
  });
  const keys = [...new Set(flat.slice(0, 200).flatMap((cells) => [...cells.keys()]))].slice(0, 24);
  return [keys, ...flat.map((cells) => keys.map((key) => cells.get(key) ?? ""))];
}
